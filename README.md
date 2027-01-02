# 🎁 Gift Cards

A secure, privacy-first application for managing all your gift cards in one place.

The system ensures **zero server knowledge** by encrypting sensitive data on the client side. It supports logging in from any device using your email and Google, and sends notifications when cards are about to expire—so you never forget to use them.

You can also **search for a store name** to instantly see:
- Which gift cards you already own that are valid for that store
- Which suppliers offer new gift cards for that store

Built with:

- **Frontend**: React + TypeScript + Vite + TailwindCSS  
- **Backend**: NestJS + TypeScript + MongoDB  
- **Authentication**: [Vidar](https://github.com/omerg864/Vidar), with email or Google  
- **Emails and Slack**: Heimdall  
- **Usage numbers**: Bifrost, with IDs only and never what is on a card  
- **Deployment**: Vercel-ready frontend & server-compatible backend

---

## 🌟 Features

### 🔐 Security & Access
- Zero server knowledge: card data is encrypted client-side
- Login using Google or email to sync across devices
- See where you are logged in, and log out the other devices

### 💳 Gift Card Management
- Add, encrypt, and organize gift cards
- Attach expiration dates and get notified before they expire
- Upload and view supplier logos

### ☁️ Cloud Storage
- Images are stored via Cloudinary
- Supplier metadata and images managed easily

---

## 🚀 Installation

### Prerequisites

- Node.js v22+
- MongoDB Atlas (or local MongoDB)
- Cloudinary account
- A GitHub token that may read packages, in `~/.npmrc`
- Google Developer credentials

---

### 📁 Clone & Install

```bash
git clone https://github.com/omerg864/gift-cards.git
cd gift-cards

# Install server dependencies
cd server
npm install

# Install client dependencies
cd ../client
npm install
```

---

## ⚙️ Environment Variables

Copy `server/.env.example` and `client/.env.example` to `.env` beside them. They explain each setting. In
development, emails are printed in the terminal instead of sent.

Changing or resetting the encryption key uses a MongoDB transaction, so the
database must be a replica set. Atlas always is; start a local `mongod` with
`--replSet`.

---

## ⏰ Daily jobs

Google Cloud Scheduler calls the live server every day: at 03:00 to update the shop lists, and at 09:00 to remind
users of cards that expire soon (Israel time). Lists that could not be updated are named in a Slack message, and the
old ones stay.

The gold card (תו הזהב) is not in the daily update, because its site answers only in Israel. Update it from a computer
in Israel every few months. This writes to the database in `server/.env`:

```bash
cd server && npm run gold-card
```

Set the daily jobs up once, and again after `JOBS_API_KEY` changes. It asks for the key and hides it:

```bash
./infra/schedule.sh <Google project>
```

---

## 🧪 Running the App

### Start the server

```bash
cd server
npm run start:dev
```

### Start the client

```bash
cd client
npm run dev
```

Then open [http://localhost:5173](http://localhost:5173) in your browser.

---

## 📦 Project Structure

```
gift-cards/
├── client/        # React frontend (Vite)
│   └── src/
├── server/        # NestJS backend
│   ├── src/app/   # auth, users, cards, suppliers, jobs, messages, events
│   └── test/      # tests of the whole server, with a real database
├── shared/        # Types and checks that both use
```

---

## ✅ Deployment Notes

- Frontend is ready to deploy on **Vercel**
- Backend can be deployed using **Render**, **Railway**, or any Node-compatible service
- A login from Odin can do what the user can, except change the encryption key or delete the account
- `GET /api/jobs/monthly-email` sends the expiry reminders, and with `?check=true` only counts them
- Ensure all `.env` variables are set in the hosting environments

---

## 🤝 Contributing

Fork the repository, create a new branch, and submit a pull request. All improvements are welcome.
