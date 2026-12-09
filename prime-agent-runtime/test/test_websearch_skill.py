from __future__ import annotations

import importlib.util
import json
import os
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import ModuleType
from unittest.mock import patch

import httpx2 as httpx


SKILL = Path(__file__).parents[2] / "packages/coding-agent/skills/websearch/src/websearch/__init__.py"
ECO_CREDENTIAL = "service:websearch:eco"
ECO_ENDPOINT = "https://ydc-index.io/v1/eco_search"
SERPER_ENDPOINT = "https://google.serper.dev/search"
REDIRECT_URL = "https://www.google.com/goto?url=fixture-token"
ECO_RESPONSE = {
    "results": {
        "web": [
            {"title": "Eco result", "url": REDIRECT_URL, "description": "Eco snippet"},
            {"title": "Second result"},
        ],
    },
}
SERPER_RESPONSE = {
    "knowledgeGraph": {
        "title": "Prime Agent",
        "description": "Python-first harness",
        "attributes": {"Type": "Agent"},
    },
    "organic": [{"title": "Serper result", "link": "https://example.test/", "snippet": "Snippet"}],
    "peopleAlsoAsk": [{"question": "What is it?", "snippet": "An agent."}],
}


class WebsearchSkillTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self) -> None:
        self.agent_dir = Path(self.enterContext(TemporaryDirectory()))
        self.enterContext(
            patch.dict(os.environ, {"PRIME_AGENT_CODING_AGENT_DIR": str(self.agent_dir)}, clear=True)
        )
        self.requests: list[httpx.Request] = []
        self.status = 200
        self.eco_timeout = False
        self.eco_response = ECO_RESPONSE
        transport = httpx.MockTransport(self.respond)

        def offline_client(**kwargs) -> httpx.AsyncClient:
            return httpx.AsyncClient(transport=transport, **kwargs)

        # Use the locked runtime's httpx2 transport without replacing its real client.
        offline_httpx = ModuleType("httpx")
        offline_httpx.AsyncClient = offline_client
        offline_httpx.HTTPStatusError = httpx.HTTPStatusError
        offline_httpx.TimeoutException = httpx.TimeoutException
        spec = importlib.util.spec_from_file_location("websearch_skill_test", SKILL)
        assert spec and spec.loader
        self.skill = importlib.util.module_from_spec(spec)
        with patch.dict(sys.modules, {"httpx": offline_httpx, spec.name: self.skill}):
            spec.loader.exec_module(self.skill)

    def respond(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        endpoint = str(request.url.copy_with(query=None))
        if endpoint == SERPER_ENDPOINT:
            return httpx.Response(200, json=SERPER_RESPONSE)
        if endpoint == ECO_ENDPOINT:
            if self.eco_timeout:
                raise httpx.ReadTimeout("", request=request)
            return httpx.Response(self.status, json=self.eco_response)
        self.fail(f"Unexpected HTTP request: {request.method} {request.url}")

    def write_auth(self, **keys: str) -> None:
        (self.agent_dir / "auth.json").write_text(
            json.dumps({provider: {"type": "api_key", "key": key} for provider, key in keys.items()}),
            encoding="utf-8",
        )

    async def test_default_serper_keeps_request_and_output_contract(self) -> None:
        self.write_auth(serper="stored-serper", **{ECO_CREDENTIAL: "stored-eco"})
        os.environ.update(SERPER_API_KEY=" ambient-serper ", YOU_API_KEY="ambient-eco")
        result = await self.skill.run("prime agent")
        self.assertEqual(len(self.requests), 1)
        request = self.requests[0]
        self.assertEqual((request.method, str(request.url)), ("POST", SERPER_ENDPOINT))
        self.assertEqual(request.headers["x-api-key"], "ambient-serper")
        self.assertEqual(json.loads(request.content), {"q": "prime agent"})
        self.assertEqual(
            result,
            'Results for query "prime agent":\n\nKnowledge Graph: Prime Agent\nPython-first harness\nType: Agent'
            "\n\n---\n\nResult 0: Serper result\nURL: https://example.test/\nSnippet"
            "\n\n---\n\nPeople Also Ask:\nQ: What is it?\nA: An agent.",
        )

    async def test_papi_46_eco_uses_only_its_endpoint_and_preserves_result_urls(self) -> None:
        self.write_auth(serper="stored-serper", **{ECO_CREDENTIAL: "stored-eco"})
        os.environ.update(
            PRIME_AGENT_WEBSEARCH_PROVIDER="eco",
            YOU_API_KEY=" ambient-eco ",
            SERPER_API_KEY="ambient-serper",
            PRIME_AGENT_WEBSEARCH_TIMEOUT="19",
            PRIME_AGENT_WEBSEARCH_NUM_RESULTS="1",
        )
        query = "prime & eco?"
        result = await self.skill.run(query)
        self.assertEqual(len(self.requests), 1)
        request = self.requests[0]
        self.assertEqual(request.method, "GET")
        self.assertEqual(str(request.url.copy_with(query=None)), ECO_ENDPOINT)
        self.assertEqual(dict(request.url.params), {"query": query})
        self.assertEqual(request.headers["x-api-key"], "ambient-eco")
        self.assertEqual(request.extensions["timeout"]["read"], 19)
        self.assertEqual(
            result, f'Results for query "{query}":\n\nResult 0: Eco result\nURL: {REDIRECT_URL}\nEco snippet'
        )

    async def test_papi_46_eco_reloads_stored_key_and_keeps_call_overrides(self) -> None:
        os.environ.update(
            PRIME_AGENT_WEBSEARCH_PROVIDER="eco",
            YOU_API_KEY="   ",
            ECO_API_KEY="wrong-env-name",
            MY_ECO_KEY="referenced-eco-key",
            PRIME_AGENT_WEBSEARCH_TIMEOUT="99",
            PRIME_AGENT_WEBSEARCH_NUM_RESULTS="0",
        )
        self.write_auth(serper="stored-serper", eco="model-eco", **{ECO_CREDENTIAL: "MY_ECO_KEY"})
        unlimited = await self.skill.run("eco", timeout=3, num_results=2)
        self.write_auth(eco="model-eco", **{ECO_CREDENTIAL: "updated-eco"})
        truncated = await self.skill.run("eco", timeout=3, num_results=2, max_output=100)
        self.assertEqual(len(self.requests), 2)
        self.assertEqual(
            [request.headers["x-api-key"] for request in self.requests], ["referenced-eco-key", "updated-eco"]
        )
        self.assertEqual(self.requests[-1].extensions["timeout"]["read"], 3)
        self.assertTrue(unlimited.endswith("Result 1: Second result"))
        self.assertLessEqual(len(truncated), 100)
        self.assertIn(f"[output truncated, {len(unlimited)} chars total]", truncated)
        self.assertTrue(truncated.endswith("Result 1: Second result"))

    async def test_papi_46_eco_never_uses_model_key_and_gives_pi_login_guidance(self) -> None:
        self.write_auth(serper="stored-serper", eco="model-eco")
        os.environ.update(PRIME_AGENT_WEBSEARCH_PROVIDER="eco", SERPER_API_KEY="ambient-serper")
        result = await self.skill.run("eco")
        self.assertEqual(self.requests, [])
        self.assertIn("no You.com Eco API key", result)
        self.assertIn("https://you.com/platform", result)
        self.assertIn('/login, switch to MCP Connections, choose "You.com Eco (web search)"', result)

    async def test_papi_46_blank_credential_env_reference_is_missing(self) -> None:
        self.write_auth(eco="MY_ECO_KEY", **{ECO_CREDENTIAL: "MY_ECO_KEY"})
        os.environ.update(PRIME_AGENT_WEBSEARCH_PROVIDER="eco", MY_ECO_KEY="")
        for value in ("", "  "):
            with self.subTest(value=value):
                os.environ["MY_ECO_KEY"] = value
                request_count = len(self.requests)
                result = await self.skill.run("eco")
                self.assertEqual(self.requests[request_count:], [])
                self.assertIn("no You.com Eco API key", result)

    async def test_papi_46_eco_timeout_with_no_message_reports_provider_and_kind(self) -> None:
        os.environ.update(PRIME_AGENT_WEBSEARCH_PROVIDER="eco", YOU_API_KEY="dummy-eco", SERPER_API_KEY="dummy-serper")
        self.eco_timeout = True
        result = await self.skill.run("example query")
        self.assertEqual([str(request.url.copy_with(query=None)) for request in self.requests], [ECO_ENDPOINT])
        self.assertIn("Eco", result)
        self.assertIn("timeout", result.lower())
        self.assertIn("ReadTimeout", result)

    async def test_papi_46_eco_empty_and_http_error_do_not_fallback(self) -> None:
        os.environ.update(PRIME_AGENT_WEBSEARCH_PROVIDER="eco", YOU_API_KEY="dummy-eco", SERPER_API_KEY="dummy-serper")
        self.eco_response = {"results": {"web": []}}
        empty = await self.skill.run("eco")
        self.status = 429
        self.eco_response = {"error": "Rate limit reached for key dummy-eco"}
        error = await self.skill.run("eco")
        self.assertEqual(
            [str(request.url.copy_with(query=None)) for request in self.requests], [ECO_ENDPOINT] * 2
        )
        self.assertEqual(empty, 'Results for query "eco":\n\nNo results returned for query: eco')
        self.assertIn("Eco search error (429)", error)
        self.assertNotIn("dummy-eco", error)
