# WorkFlow interface

The public entry point is the live job board. Search terms, filters, sort and pagination live in the URL. The site never inserts sample jobs, fake counts or online indicators. An unavailable API offers a retry. An empty search offers a way to change the query.

## Visual system

- DM Sans handles navigation, forms, numbers and job titles. Newsreader italic appears in the board headline. Fontsource packages ship with the build. Lucide supplies the interface icons.
- Ink (#121c33), paper (#ffffff) and cobalt (#2b50e3) anchor the light palette. The dark palette uses the same semantic variables in [index.css](frontend/job-portal/src/index.css).
- The [flight illustration](frontend/job-portal/public/flight.svg) is decorative. The adjacent heading and search controls carry all the information.
- Listing monograms come from employer names. They never imply verification. Skill checks indicate exact profile matches. Text labels identify hiring states.
- The listing link covers its card. The bookmark is an independent, keyboard-accessible button. Filters collapse below 941 px. The search form stacks at 700 px.
- Keep the board readable at 320 px, with long job titles and at either theme setting. Run the browser test after changing the layout.
