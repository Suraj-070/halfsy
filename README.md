# Halfsy

Expense tracker with shared rooms. `server/` is Node + Express + MongoDB, `app/` is Expo (iPhone, Android, web).
Needs Node 22+.

## 1. Run the server
    cd server
    cp .env.example .env      # add your MongoDB Atlas address and a JWT secret
    npm install
    npm test
    npm start

## 2. Run the app
    cd app
    cp .env.example .env      # set EXPO_PUBLIC_API_URL
    npm install
    npx expo start            # press w for web, or scan the QR code with Expo Go

On a real phone, `localhost` means the phone itself. Use your computer's Wi-Fi address,
for example `EXPO_PUBLIC_API_URL=http://192.168.1.20:4000`, with both on the same Wi-Fi.

## 3. Share with family
1. Host `server/` (Render, Railway, etc.). Set the same variables, plus `TRUST_PROXY=1`.
2. Web: in `app/`, run `npx expo export --platform web` and upload `dist/` to Netlify or Vercel
   (add a rewrite of all paths to `/index.html`). Then set `WEB_ORIGIN` on the server to that address.
3. Android: put your server address in `eas.json`, then `npx eas-cli@latest build -p android --profile preview`.
4. iPhone app: needs the paid Apple Developer Program. Change `com.example.halfsy` in `app.json` first.
   Until then, use the web version and "Add to Home Screen".

## Good to know
- Photos need a free Cloudinary account (`CLOUDINARY_URL`). Without it everything else works.
- Currency conversion needs a free ExchangeRate-API key (`EXCHANGE_RATE_API_KEY` in `server/.env`). Totals for an
  expense use the rate saved when it was entered, even if you type an earlier date.
- Room bills are visible to the whole room. With "Take turns", the next person is picked after each
  payment. Whoever taps "I paid" is recorded as payer. Turn on "Split this expense" if the others
  should owe their share.
- Password reset emails need `SMTP_URL` and `MAIL_FROM`. Without them the code is printed in the
  server terminal. Set `NODE_ENV=production` when hosted so codes are never logged.
- A deleted expense can be undone from the pop-up. It is removed for good about an hour later.
- After a repayment is confirmed, earlier shared expenses in that currency are locked.

## Phone push notifications
Inside Expo Go the app only shows notifications for room activity while it is open. For real push:
run `npx eas-cli@latest init` in `app/`, set up push credentials (FCM for Android, the paid Apple
program for iPhone), and install a development or store build.

## Also in the app
- Personal and room money are kept apart: personal totals, budgets and reports leave out room expenses; Home shows your room share on its own line.
- Each room has Overview, Expenses, Media and Members tabs. Media is a grid of every attached photo; tap one to view it full screen inside the app.
- Offline: saved data stays readable and new expenses sync later. Photos, edits, bills and payments need a connection.
- App lock: in Profile, on phones only. Face ID needs a development build; Expo Go falls back to the passcode.
- Invite links: set `EXPO_PUBLIC_WEB_URL` to your hosted web app so links work for anyone.
  Without it, a link only opens the app on your own network.
- Text follows the phone's text size setting (capped so layouts hold).

## Live sync
Open apps update by themselves when you or a room member changes something (Socket.io).
New expenses without a photo, repeat or custom split show at once and are sent in the
background. The app also opens from the last saved data while the server is waking up.

## Recurring, shopping list, comments, simple mode
- Profile > Recurring: monthly totals, edit, pause, reminder days and time, overdue follow-ups.
- Room > List: shared shopping list; bought items become one split expense.
- Room expenses have comments (open the expense, then Comments).
- Settings > Preferences > Simple mode: bigger text, fewer things on the home screen.

## Your own categories and notes
Tap New at the end of the category row while adding; remove them in Preferences. The Note button
adds up to 500 characters, visible to room members on shared expenses.

## Not built yet
Web or email reminders, email verification at sign-up, a privacy policy page.

## Not tested
Real iPhone or Android devices (camera, reminders, haptics, swipe, CSV sharing), a real MongoDB
server (tests use an in-memory stand-in), Cloudinary uploads, the live rate service,
reset emails, phone push,
app lock, PDF sharing and large text on phones.
Have a Nepali speaker check the wording in `app/src/lib/i18n.js`.
