# Child progress in `/agents`

Select a running child in the roster to see its latest accepted progress note
under its row. The note wraps to the terminal width and shows as many lines as
fit without hiding the selected row. Moving the selection only changes what is
shown; it does not send input to either child. A retained child can show fresh
notes during follow-up work. Blank notes, notes from idle children, and notes
on summary rows are not shown. The Activity column is unchanged.

The view uses live roster updates, not saved session history. If the connected
daemon does not advertise child progress notes, the roster works as before.
