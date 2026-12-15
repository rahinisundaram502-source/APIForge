# APIForge

APIForge is a local-first web application for testing, documenting, and monitoring REST APIs.

## Tech Stack

- **Frontend (`client/`):** React (Vite), JavaScript, `react-router-dom`, plain CSS
- **Backend (`server/`):** Node.js, Express, MongoDB (`mongoose`), `bcryptjs`, `jsonwebtoken`, `node-cron`

## Features

1. **Authentication:** Register, log in, and log out using `bcryptjs` password hashing and JWT (`jsonwebtoken`) route protection. Each user only sees their own data.
2. **Request Builder & Proxy Runner:** Send `GET`, `POST`, `PUT`, `PATCH`, and `DELETE` requests with URL, query parameters, headers, Bearer token, and validated JSON bodies. Outbound requests run from the Node.js server with a 10-second timeout to avoid browser CORS issues and display status, response time, payload size, headers, and formatted body.
3. **Collections:** Create, rename, and delete collections; save, open, update, and delete requests inside collections.
4. **Tests & Rule-Based Test Generation:** Create assertions (`status_equals`, `time_below`, `json_exists`, `json_equals`), run all tests for a request with pass/fail results and a summary, or click **Generate tests** to create editable rule-based suggestions from the last response.
5. **Docs:** One documentation page per collection showing method, URL, headers, body, and saved example response while automatically hiding tokens and passwords.
6. **Monitors:** Schedule saved requests on 1, 5, or 15 minute intervals using `node-cron`, storing every check result and showing history, uptime %, and average response time.
7. **Dashboard:** View total test runs, passed count, failed count, average response time, and recent test run results.

## Folder Structure

```text
apiforge/
├── .gitignore
├── README.md
├── client/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── api/client.js
│       ├── components/
│       │   ├── CollectionsPanel.jsx
│       │   ├── KeyValueEditor.jsx
│       │   ├── Layout.jsx
│       │   ├── ProtectedRoute.jsx
│       │   ├── ResponseViewer.jsx
│       │   └── TestRunnerPanel.jsx
│       ├── context/AuthContext.jsx
│       ├── pages/
│       │   ├── DashboardPage.jsx
│       │   ├── DocsPage.jsx
│       │   ├── LoginPage.jsx
│       │   ├── MonitorsPage.jsx
│       │   ├── RegisterPage.jsx
│       │   └── WorkspacePage.jsx
│       ├── App.jsx
│       ├── index.css
│       └── main.jsx
└── server/
    ├── .env.example
    ├── package.json
    └── src/
        ├── db.js
        ├── index.js
        ├── middleware/auth.js
        ├── models/
        │   ├── Collection.js
        │   ├── Monitor.js
        │   ├── MonitorResult.js
        │   ├── Request.js
        │   ├── Test.js
        │   ├── TestResult.js
        │   └── User.js
        ├── routes/
        │   ├── auth.js
        │   ├── collections.js
        │   ├── dashboard.js
        │   ├── docs.js
        │   ├── monitors.js
        │   ├── proxy.js
        │   ├── requests.js
        │   └── tests.js
        └── services/
            ├── httpRunner.js
            ├── monitorScheduler.js
            ├── sanitizer.js
            └── testEngine.js
```

## Setup & Running Locally

### 1. MongoDB & Server Setup

Make sure MongoDB is running locally (default URI: `mongodb://127.0.0.1:27017/apiforge`):

```powershell
# On Windows, check that the MongoDB service is running:
Get-Service *mongo*
```

Then install server dependencies:

```powershell
cd server
npm install
```

Create `server/.env` from `server/.env.example` (if not already present) and set `MONGODB_URI` and a strong `JWT_SECRET`:

```env
PORT=5000
HOST=127.0.0.1
MONGODB_URI=mongodb://127.0.0.1:27017/apiforge
JWT_SECRET=replace_with_a_long_random_secret
CLIENT_ORIGIN=http://localhost:5173
```

Start the backend server (binds strictly to `127.0.0.1:5000`):

```powershell
npm run dev
```

### 2. Client Setup

In a second terminal:

```powershell
cd client
npm install
npm run dev
```

Open `http://127.0.0.1:5173` in your browser.

## Database Models (MongoDB / Mongoose)

- `User`
- `Collection`
- `Request`
- `Test`
- `TestResult`
- `Monitor`
- `MonitorResult`

## Safety Notes

- Server binds only to `127.0.0.1`.
- All route IDs are validated as MongoDB ObjectIds, login credentials require string inputs, and every query is scoped by `userId`.
- `server/.env` is excluded via `.gitignore`.
- Sensitive tokens, API keys, cookies, and passwords are masked in generated collection documentation.
