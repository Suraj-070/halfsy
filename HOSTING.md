# Putting Halfsy online

## 1. Database (MongoDB Atlas, free)
Create a free cluster and a database user. Copy the connection string (end it with `/halfsy`).

## 2. Code on GitHub (private repository)
    cd E:\halfsy\halfsy
    git init
    git add .
    git status        # no .env file may be listed
    git commit -m "Halfsy"
    git branch -M main
    git remote add origin https://github.com/YOURNAME/halfsy.git
    git push -u origin main

## 3. Render
New > Blueprint > pick the repository. Fill in MONGODB_URI, CLOUDINARY_URL and
EXCHANGE_RATE_API_KEY. For the three web addresses type `https://example.invalid` for now.

## 4. Connect the two
Copy both addresses Render gives you (no slash at the end):
- halfsy-api: set `WEB_ORIGIN` to the web address.
- halfsy-web: set `EXPO_PUBLIC_API_URL` to the API address and `EXPO_PUBLIC_WEB_URL` to the web address,
  then use Manual Deploy > Clear build cache & deploy.

In Atlas > Network Access, add the outbound IP addresses shown on the halfsy-api page (Connect > Outbound).

## 5. Phones
- iPhone (no Apple fee): open the web address in Safari > Share > Add to Home Screen.
- Android APK: put the API and web addresses in `app/eas.json` under `preview.env`, then
      cd app
      npx eas-cli@latest login
      npx eas-cli@latest build -p android --profile preview

## Free plan limits
- The API sleeps after 15 minutes without use, so the first request can take about a minute.
- Password reset emails do not work: free Render services cannot use SMTP. A paid instance fixes this
  (then add SMTP_URL and MAIL_FROM to halfsy-api).
