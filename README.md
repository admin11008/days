# Days — Live Countdown & Countup Moments

A modern glassmorphic web app to track any future or past date live in **Days, Hours, Minutes, and Seconds**, complete with photos, videos, YouTube-style embeds, folders, filters, sorting, multiple views, curated wallpapers, light/dark mode, and Firebase Authentication.

## Live Site

- **Custom Domain:** `https://days.sni.org.in`
- **Firebase Hosting:** `https://days-sni-app.web.app`

## Features

- Live future countdown (`Upcoming`) & past countup (`Elapsed`) ticking every second
- Full breakdown: Years / Months / Days, Total Weeks, Total Hours, Total Seconds, and optional progress bar
- Instant standalone Date Calculator with copy & Save-as-Moment
- Title, detailed notes, tags, pinning, and custom folders with emojis & colors
- Drag-and-drop photo & video uploads (stored locally in IndexedDB)
- YouTube & Vimeo 16:9 embedded players + rich web link cards
- 5 views: **Grid**, **Video Feed (YouTube-style)**, **List**, **Table** (sortable), and **Timeline**
- Light / Dark theme toggle + **Wallpaper Studio** (12 curated presets, custom image upload/URL, blur & dim sliders)
- **Firebase Auth**: Google (Gmail) Sign-In & Email/Password login, signup, and password reset

## Development

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env` and fill in your Firebase web app config keys to connect live authentication.

## Build & Deploy

```bash
npm run build
npx firebase-tools deploy --only hosting,auth --project days-sni-app
```
