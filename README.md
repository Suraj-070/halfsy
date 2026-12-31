<p align="center">
  <img src="docs/media/banner.png" alt="Halfsy. Track what you spend. Split what you share. Know who owes whom." width="100%">
</p>

<p align="center">
  <a href="https://halfsy-web.onrender.com"><b>Open the web app</b></a> &nbsp;|&nbsp;
  <a href="#run-it-yourself">Run it yourself</a> &nbsp;|&nbsp;
  <a href="#how-it-works">How it works</a> &nbsp;|&nbsp;
  <a href="HOSTING.md">Host it</a>
</p>

<p align="center">
  <img alt="Expo SDK 58" src="https://img.shields.io/badge/Expo-SDK_58-7453F7?logo=expo&logoColor=white">
  <img alt="React Native 0.88" src="https://img.shields.io/badge/React_Native-0.88-7453F7?logo=react&logoColor=white">
  <img alt="Express 5" src="https://img.shields.io/badge/Express-5-062B1F?logo=express&logoColor=white">
  <img alt="MongoDB" src="https://img.shields.io/badge/MongoDB-Mongoose_9-062B1F?logo=mongodb&logoColor=white">
  <img alt="Socket.IO 4" src="https://img.shields.io/badge/Socket.IO-4-062B1F?logo=socketdotio&logoColor=white">
</p>

Halfsy is an expense tracker for people who share a home. It keeps two kinds of money apart: what you
spend on yourself, and what you share with a room. One app runs on iPhone, Android and the web, in
English and Nepali.

## See it work

Maya adds a dinner and splits it. Kiran's phone updates by itself, Kiran pays Maya back, and Maya confirms.

<p align="center">
  <img src="docs/media/live-sync.gif" alt="Two phones side by side. Maya adds an A$84.50 dinner and splits it, Kiran's balance changes to A$42.25 owed, Kiran marks it as paid, Maya confirms, and both phones show All settled." width="100%">
</p>

<p align="center"><a href="docs/media/live-sync.mp4">Watch it as a video (MP4, 16 seconds)</a></p>

## What you get

<img src="docs/media/yours.png" alt="Your half: the home screen, adding an expense, six months of spending, and monthly budgets" width="100%">

- **Add an expense quickly.** A number pad, categories you can extend, notes, and one tap to add a usual purchase again.
- **Budgets that warn you early.** Set a monthly limit in total or per category. Halfsy tells you at 80%.
- **Six months at a glance**, plus a monthly PDF report and a CSV export.

<img src="docs/media/ours.png" alt="The shared half: a room's overview, its expenses, the shopping list, and recurring bills" width="100%">

- **Split it your way:** equally, by amount, by percent, or just show it to the room without splitting.
- **Take turns on bills.** Halfsy picks the next person after each payment and can remind you before the due date.
- **One shopping list.** Tick what you bought, then turn the ticked items into a single split expense.
- **Ask about an expense where it lives.** Every shared expense has comments.
- **Invite with a code, link or QR.** You can also add someone by name before they have an account.

<img src="docs/media/looks.png" alt="The home screen in light mode, dark mode, and Nepali" width="100%">

- **Four currencies:** AUD, NPR, USD and INR. Each expense keeps the exchange rate from the day it was entered, so past totals do not move.
- **Works offline.** Saved data stays readable and new expenses sync later.
- **Simple mode** for bigger text and a calmer home screen, and an **app lock** on phones.

## How settling up works

<img src="docs/media/settle.png" alt="Five expenses totalling A$1,883.05 between Kiran, Leo and Maya become two payments: Maya pays Kiran A$529.24 and Leo pays Kiran A$457.07" width="100%">

Money is stored as whole cents or paisa, never as decimals. Balances are kept separately for each currency.
A repayment only counts once the person receiving it confirms, and earlier shared expenses in that currency
are then locked. The rules live in [`server/src/money.js`](server/src/money.js).

## How it works

```mermaid
flowchart TB
  subgraph app["app/ (Expo)"]
    UI["iPhone, Android, web"]
    Q["Offline cache and queue"]
    UI <--> Q
  end
  subgraph server["server/ (Node, Express)"]
    API["REST API"]
    LIVE["Socket.IO"]
    JOBS["Scheduled jobs"]
  end
  UI -- "JSON + sign-in token" --> API
  API -- "after a saved change" --> LIVE
  LIVE -. "changed" .-> UI
  API --> DB[("MongoDB")]
  JOBS --> DB
  JOBS --> FX["ExchangeRate-API"]
  API -. "photos, optional" .-> IMG["Cloudinary"]
  API -. "push, optional" .-> PUSH["Expo push"]
  classDef v fill:#7453F7,stroke:#7453F7,color:#fff
  classDef m fill:#5EF2C0,stroke:#5EF2C0,color:#062B1F
  class UI,Q v
  class API,LIVE,JOBS m
```

The live channel never carries your data. It only says that something changed, and each app then fetches
through the normal, access-checked API:

```mermaid
sequenceDiagram
  participant M as Maya's app
  participant S as Server
  participant K as Kiran's app
  M->>S: Add dinner, A$84.50, split equally
  S-->>M: Saved
  S-)K: "changed"
  K->>S: Get the room
  S-->>K: You owe A$42.25
  K->>S: I paid A$42.25
  S-)M: "changed"
  M->>S: Confirm
  S-)K: "changed"
  Note over M,K: All settled
```

```text
halfsy/
├─ app/                Expo app
│  └─ src/
│     ├─ app/          Screens (Expo Router)
│     └─ lib/          Theme, offline queue, translations, shared parts
├─ server/             API
│  ├─ src/             Routes, models, money rules, live sync
│  └─ test/            Tests, with an in-memory database
└─ render.yaml         Hosting setup for Render
```

## Run it yourself

You need Node 22 or newer and a free [MongoDB Atlas](https://www.mongodb.com/atlas) database.

**1. Start the server**

```sh
cd server
cp .env.example .env      # add your MongoDB address and a JWT secret
npm install
npm test
npm start
```

**2. Start the app**

```sh
cd app
cp .env.example .env      # set EXPO_PUBLIC_API_URL
npm install
npx expo start            # press w for web, or scan the QR code with Expo Go
```

On a real phone, `localhost` means the phone itself. Use your computer's Wi-Fi address instead, for example
`EXPO_PUBLIC_API_URL=http://192.168.1.20:4000`, with both devices on the same Wi-Fi.

<details>
<summary><b>Server settings</b></summary>

| Variable | Needed? | What it does |
| --- | --- | --- |
| `MONGODB_URI` | Yes | Your MongoDB connection string |
| `JWT_SECRET` | Yes | 32 or more random characters, used to sign people in |
| `PORT` | No | Defaults to `4000` |
| `EXCHANGE_RATE_API_KEY` | For conversion | Free key from [ExchangeRate-API](https://www.exchangerate-api.com) |
| `CLOUDINARY_URL` | For photos | Free Cloudinary account. Everything else works without it |
| `SMTP_URL`, `MAIL_FROM` | For reset emails | Without them, the reset code is printed in the server terminal |
| `WEB_ORIGIN` | When hosted | Web addresses allowed to call the API, comma separated |
| `TRUST_PROXY` | When hosted | Set to `1` behind Render or Railway |
| `NODE_ENV` | When hosted | Set to `production` so reset codes are never logged |

</details>

<details>
<summary><b>App settings</b></summary>

| Variable | Needed? | What it does |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | Yes | Address of your server |
| `EXPO_PUBLIC_WEB_URL` | For invites | Address of your hosted web app. Without it, invite links only work on your own network |

</details>

## Put it online

[HOSTING.md](HOSTING.md) covers the free setup with MongoDB Atlas and Render, step by step.

- **Web:** run `npx expo export --platform web` in `app/`, upload `dist/`, and rewrite all paths to `/index.html`.
- **Android:** put your server address in `app/eas.json`, then run `npx eas-cli@latest build -p android --profile preview`.
- **iPhone:** a native build needs the paid Apple Developer Program, and your own `bundleIdentifier` in `app/app.json`. Until then, open the web app in Safari and choose Add to Home Screen.

<details>
<summary><b>Phone push notifications</b></summary>

Inside Expo Go, the app only shows room activity while it is open. For real push, run
`npx eas-cli@latest init` in `app/`, set up push credentials (FCM for Android, the paid Apple program for
iPhone), and install a development or store build.

</details>

<details>
<summary><b>Good to know</b></summary>

- Personal totals, budgets and reports leave out room expenses. Home shows your room share on its own.
- Room bills are visible to the whole room. Whoever taps "I paid" is recorded as the payer. Turn on "Split this expense" if the others should owe their share.
- A deleted expense can be undone from the pop-up. It is removed for good about an hour later.
- Photos, edits, bills and payments need a connection. Only new expenses can be added offline.
- App lock is on phones only. Face ID needs a development build; Expo Go falls back to the passcode.
- Text follows the phone's text size setting, capped so layouts hold.

</details>

## Project status

**Not built yet:** web or email reminders, email verification at sign-up, and a privacy policy page.

**Not tested yet:** real iPhone and Android devices (camera, reminders, haptics, swipe, CSV and PDF sharing,
app lock, large text), a real MongoDB server (the tests use an in-memory stand-in), Cloudinary uploads,
the live rate service, reset emails, and phone push.

**Help wanted:** a Nepali speaker to check the wording in [`app/src/lib/i18n.js`](app/src/lib/i18n.js).

<sub>The screenshots and video show the real app running with invented people and amounts.</sub>
