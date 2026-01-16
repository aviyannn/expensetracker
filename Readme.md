# Expense Tracker Web App

A modern web application for tracking shared expenses, splitting costs, and visualizing spending. Designed for roommates and student households.

## Tech Stack
- Vanilla JavaScript
- Firebase Authentication
- Chart.js
- HTML5 / CSS3 (Tailwind-inspired styles)

## Features
- Secure authentication (Email/Password, Google)
- Protected routes with session guard
- Shared expense splitting
- Category-based spending analytics
- Offline-first using localStorage
- Modular, scalable frontend architecture

## Project Structure
web/
├── index.html        # Landing page
├── login.html        # Authentication
├── dashboard.html    # Main app
└── assets/
    ├── css/app.css
    └── js/
        ├── firebase-init.js
        ├── auth.js
        ├── guard.js
        ├── dashboard.js
        └── landing.js

## Running Locally
cd web
python3 -m http.server 5500
Open http://localhost:5500/index.html