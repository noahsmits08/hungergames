# Hunger Games Arena

## Run locally

Requires Node.js 22.5 or newer.

```powershell
npm run seed
npm start
```

Open `http://localhost:3000`. The seed command is safe to rerun; it fills any missing district slots without replacing existing tributes.

## Project layout

- `frontend/` contains the page, styles, browser modules, and arena SVG assets.
- `frontend/js/app.js` loads the page data and connects the interface to the simulation.
- `frontend/js/simulation.js` contains the browser-side game rules and state.
- `frontend/js/arena-ui.js` and `frontend/js/arena-map.js` render the dashboard and map.
- `backend/server.js` serves the website and database API.
- `backend/database/` contains the SQLite database and database access/seeding code.

The simulation runs in the browser; the backend provides the tribute, weapon, and mutt data from SQLite.
