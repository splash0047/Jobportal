# WorkFlow interface

The design adapts [Mohammad Ali’s BulkApply reference](https://dribbble.com/shots/26449134-BulkApply-Website-Redesign-Work) to job discovery. WorkFlow does not automatically submit applications.

- DM Sans, deep navy surfaces, teal highlights and rounded controls are shared across candidate and recruiter pages. Dark is the initial theme. The theme switch remembers light mode.
- The original WebGL sculpture in Orbit.jsx renders a fluted torus once. CSS animates the graphic, cards and transitions. Reduced motion disables animations. Small screens prioritize the search controls.
- The hero shows filtered opening and external company counts from the API. Job monograms use employer names. Skill checks mean exact matches. Experience tags link to evidence on the details screen.
- Search, filters, sort and pagination are stored in the URL. Card links, bookmarks, manual tracking and employer links are independent keyboard targets.
- Run the backend browser tests after changing layout. Check the job board at 320 px, desktop and intermediate widths.
