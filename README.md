# PayTrack
Invoice and payment follow-up system for small businesses (MongoDB, Express, React, Node).

## Run on Windows (VS Code)
Needs Node.js 20+ and MongoDB (local Community Server or a free Atlas cluster).

Terminal 1:

    cd server
    copy .env.example .env
    npm install
    npm run dev

Terminal 2:

    cd client
    npm install
    npm run dev

Open http://localhost:5173 and create the owner account.
Edit server/.env: set JWT_SECRET, and MONGO_URI if using Atlas. SMTP settings are optional.

## Features
Owner/staff login, customers, invoices, partial payments, ageing dashboard, PDF invoices,
daily email reminders (09:00 server time), rule-based customer risk score.

## Ideas to add
Razorpay test payments, editing customers, pagination, tests, ML risk model.
