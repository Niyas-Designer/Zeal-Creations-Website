<div align="center">

<img src="./public/ZEAL%20LOGO.png" alt="ZEAL Creations Logo" width="92" />

<br />

<img src="./public/zeal-wordmark.svg" alt="ZEAL Creations" width="230" />

Design. Develop. Manufacture. Deliver.

A modern, responsive corporate website for ZEAL Creations,an integrated apparel and knitwear company based in Tiruppur, India.

<br />



<br />

Overview •Features •Technology •Setup •Structure •Deployment

</div>

🔴 Project Overview

ZEAL Creations Corporate Website is a production-ready React application created to present the company's complete apparel ecosystem—from design and product development to manufacturing, quality control, branding, retail, and final delivery.

The website is designed for:

Global and domestic buyers

Fashion brands and business partners

Retail and sourcing teams

Prospective clients

Developers maintaining or extending the platform

The application uses reusable React components, route-based navigation, responsive layouts, performance-conscious animation, WhatsApp communication, and a spam-protected business enquiry workflow (Cloudflare Turnstile + a dedicated server-side contact API).

✨ Key Features

<table>
<tr>
<td width="50%" valign="top">

🏢 Corporate Experience

Premium corporate homepage

Company profile and business journey

Infrastructure and manufacturing capabilities

Ethical and sustainable sourcing content

Management team presentation

Brand and retail ecosystem showcase

</td>
<td width="50%" valign="top">

👕 Product Experience

Product collection landing page

Five collection banner categories

Pinterest-style product gallery

Men, women, kids, infant, and travel-wear categories

Lazy-loaded image support

Future-ready product image structure

</td>
</tr>

<tr>
<td width="50%" valign="top">

📱 Responsive Interface

Mobile-first layout

Tablet and laptop optimisation

Large desktop support

Responsive navigation menu

Touch-friendly controls

Horizontal overflow protection

Accessible reduced-motion handling

</td>
<td width="50%" valign="top">

💬 Business Communication

Work With Us enquiry form

Cloudflare Turnstile spam protection

Server-side delivery with a fixed receiver email

Floating WhatsApp button

Pre-filled WhatsApp enquiry

Contact information and LinkedIn access

</td>
</tr>
</table>

🎨 Design System

The interface follows ZEAL's corporate visual identity.

Element

Usage

🔴 ZEAL Red #FF0C00

Primary actions, highlights, active states

⚫ Deep Black #111111

Navigation, footer, typography, CTA surfaces

⚪ White #FFFFFF

Main backgrounds and content contrast

◻️ Soft Neutrals

Section separation, cards, borders, supporting surfaces

🖋️ Typography

Clean, modern, editorial, corporate

🎞️ Motion

Smooth transform and opacity-based animation

🧰 Technology Stack

<div align="center">



</div>

Core technologies

Technology

Responsibility

React 19

Component-based user interface

React Router DOM 7

Client-side routing

Vite 8

Development server and production bundling

Tailwind CSS 4

Responsive styling and layout utilities

Vercel Function (contact-api/)

Server-side enquiry validation and email delivery

ESLint 9

Static analysis and code-quality checks

🗺️ Application Routes

Route

Page

/

Homepage

/about-us

About ZEAL

/design-studio

Design Studio

/products

Product Shop

/our-brand

Brand Portfolio

/services

Services

/why-zeal

Why ZEAL

/promotion-video

Promotion Video

/contact-us

Work With Us

/csr

Corporate Social Responsibility

/infrastructure

Infrastructure

/investors

Investor Information

/careers

Careers

/privacy-policy

Privacy Policy

Unknown routes are redirected to the homepage.

📁 Project Structure

zeal-website/
│
├── public/
│   ├── products/
│   │   ├── banners/
│   │   └── gallery/
│   ├── company images
│   ├── management images
│   ├── brand assets
│   ├── ZEAL LOGO.png
│   └── zeal-wordmark.svg
│
├── src/
│   ├── assets/
│   │
│   ├── components/
│   │   ├── AboutCompanySection.jsx
│   │   ├── AboutZealPage.jsx
│   │   ├── BrandPartnersSection.jsx
│   │   ├── CategoryPage.jsx
│   │   ├── DesignStudioPage.jsx
│   │   ├── EthicalSustainableSourcingSection.jsx
│   │   ├── FloatingContactForm.jsx
│   │   ├── HeroCarousel.jsx
│   │   ├── ManagementTeamSection.jsx
│   │   ├── Navbar.jsx
│   │   ├── ProductShopPage.jsx
│   │   ├── PromotionVideoPage.jsx
│   │   ├── ScrollRevealSection.jsx
│   │   ├── ScrollToTop.jsx
│   │   ├── ServicesPage.jsx
│   │   ├── SiteFooter.jsx
│   │   ├── StatsHighlightSection.jsx
│   │   ├── WhyZealPage.jsx
│   │   └── WorkWithUsPage.jsx
│   │
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
│
├── .env.example
├── .gitignore
├── eslint.config.js
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
└── README.md

🚀 Getting Started

Prerequisites

Install:

Node.js — current LTS release recommended

npm

Git

1. Clone the repository

git clone <REPOSITORY_URL>
cd zeal-website

2. Install dependencies

npm install

3. Create the environment file

macOS / Linux:

cp .env.example .env.local

Windows:

copy .env.example .env.local

4. Add local-development values (names only; get the values from the project owner)

VITE_CONTACT_API_URL=<Vercel PREVIEW URL of zeal-contact-api>/api/contact
VITE_TURNSTILE_SITE_KEY_DEV=<Turnstile DEV widget site key>
VITE_CATALOG_ANALYZE_ENDPOINT=<catalogue AI endpoint URL>

Local development must point at the Preview deployment of the contact API and
the DEV Turnstile widget. Never put the production API URL or the production
Turnstile site key in .env.local: the production API only accepts the real
site origins, so a localhost page will fail with "Failed to fetch" (CORS).

The legacy VITE_EMAILJS_* and VITE_CONTACT_RECEIVER_EMAIL variables no longer
exist and must not be added back; EmailJS is now called only from the server.

5. Start development

npm run dev

Vite will normally start the project at:

http://localhost:5173

⚙️ Available Commands

Command

Description

npm run dev

Start the Vite development server

npm run lint

Run ESLint checks

npm run build

Create the production build

npm run preview

Preview the production build locally

Before every deployment:

npm run lint
npm run build

📧 Contact Form Architecture

The business enquiry form is located at:

src/components/WorkWithUsPage.jsx

Flow

Browser (zealgroups.in on Firebase Hosting)
  -> Cloudflare Turnstile challenge (site key is public)
  -> POST /api/contact on the separate Vercel project "zeal-contact-api" (folder contact-api/)
  -> server checks: CORS and origin, per-IP rate limit, honeypot, minimum fill time,
     field validation, link limit, Turnstile verification (success, action, hostname),
     per-email rate limit
  -> EmailJS REST API using the PRIVATE key, to a receiver fixed on the server

The browser never sees the EmailJS keys or the receiver address, and EmailJS
is set to Server-side API mode, so requests that only carry the public key
are rejected by EmailJS (HTTP 403).

Rejections return a JSON "code" (for example too_fast, turnstile_failed,
rate_limited_ip) and are logged by the API as "contact: reject ...", which
makes debugging possible without exposing any secret. Details and the full
server-side variable table are in contact-api/README.md.

Environment variables (names only; values live in Vercel / the shell, never in git)

Website build (Vite, baked into the bundle at build time):
  VITE_CONTACT_API_URL            contact API endpoint
  VITE_TURNSTILE_SITE_KEY         production Turnstile site key
  VITE_TURNSTILE_SITE_KEY_DEV     dev Turnstile site key (dev server only)
  VITE_CATALOG_ANALYZE_ENDPOINT   catalogue AI endpoint (unrelated to contact form)

contact-api on Vercel (never prefix with VITE_):
  TURNSTILE_SECRET_KEY            Production only
  TURNSTILE_SECRET_KEY_DEV        Preview only
  EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY, EMAILJS_PRIVATE_KEY
  CONTACT_RECEIVER_EMAIL          mandatory; use a test inbox for Preview

Security notes

Never commit .env, .env.local or any .env.* file except .env.example (placeholders only)

Never store email passwords, API secrets or OTP values in the repository

VITE_ variables are public. Never put a secret in one

Restart the development server after changing local variables

Redeploy after changing production variables

💬 WhatsApp Configuration

The floating WhatsApp component is located at:

src/components/FloatingContactForm.jsx

Phone numbers must include the country code without symbols or spaces:

const whatsappNumber = "919876543210";

The pre-filled message can be edited directly inside the same component.

🖼️ Product Image Management

Recommended structure:

public/
└── products/
    ├── banners/
    │   ├── new-arrivals.webp
    │   ├── men-boys.webp
    │   ├── women-girls.webp
    │   ├── infants.webp
    │   └── travel-wear.webp
    │
    └── gallery/
        ├── look-001.webp
        ├── look-002.webp
        ├── look-003.webp
        └── ...

Naming rules

✅ men-boys.webp
✅ look-001.webp
✅ new-arrivals.webp

❌ Men Boys Final.jpg
❌ Image (1).png
❌ New Final Updated Image.jpg

Use:

Lowercase filenames

Hyphens instead of spaces

Predictable numbering

Consistent file extensions

Recommended optimisation

Asset

Recommended size

Hero banner

300 KB–800 KB

Large section image

200 KB–600 KB

Product card image

100 KB–350 KB

Profile image

150 KB–500 KB

WebP is recommended for most website photography.

📱 Responsive Testing

Test all major changes at:

320px   Small mobile
375px   Standard mobile
390px   Modern mobile
430px   Large mobile
768px   Tablet portrait
1024px  Tablet landscape
1280px  Laptop
1440px  Desktop
1920px  Full HD

Check:

No horizontal scrolling

No clipped text or images

Navigation opens and closes correctly

Buttons remain accessible

Forms fit the viewport

Footer sections stack correctly

Product gallery scroll remains smooth

Animations do not stutter

🎞️ Animation Guidelines

For smooth performance:

Preferred properties:
• transform
• opacity

Avoid unnecessary continuous animation of:

• width
• height
• top
• left
• large blur
• heavy box-shadow

The website supports reduced-motion user preferences through the global CSS configuration.

🌐 Deployment

Production is split into two independently deployed parts:

Website  : Firebase Hosting, project rcloud-zeal-website, serves dist/
Contact  : Vercel project zeal-contact-api (folder contact-api/), not connected to Git
Catalogue: separate Vercel project zeal-catalogue (root api/); do not change it from here

Production build of the website

The contact form is only compiled in when BOTH variables are present at build
time. Pass them on the command line (shell values override env files) and never
use the DEV site key for a production build:

VITE_TURNSTILE_SITE_KEY=<production site key> \
VITE_CONTACT_API_URL=https://zeal-contact-api.vercel.app/api/contact \
VITE_CATALOG_ANALYZE_ENDPOINT=<catalogue endpoint> \
npm run build

Verify before deploying: dist/ must contain the production site key, must not
contain the DEV site key, and must not contain any "emailjs" string.

Deploy the website (needs owner approval)

firebase deploy --only hosting

Deploy the contact API (needs owner approval; run from contact-api/)

cd contact-api
npx vercel --prod

Rollback

Website: Firebase console -> Hosting -> Release history -> roll back to the previous release.
Contact API: Vercel dashboard -> zeal-contact-api -> Deployments -> promote the previous
production deployment (or "Instant Rollback").
Emergency fallback: do NOT re-enable the old browser-side EmailJS path. Spam protection
depends on EmailJS staying in Server-side API mode.

Git

git add <specific files>
git commit -m "Describe the completed update"
git push          # only when the owner has approved

✅ Pre-Deployment Checklist

npm run lint passes

npm run build succeeds

Navigation links work

Mobile menu works

Product gallery works

WhatsApp opens the correct number

Enquiry form sends successfully

Receiver email is correct

No broken images

No horizontal overflow

Footer links work

Browser console has no errors

Production build used the production Turnstile site key and contact API URL

Contact API environment variables are set in Vercel (Production and Preview)

🧑‍💻 Developer Guidelines

Keep components focused and reusable

Preserve semantic HTML and accessibility labels

Use Link and NavLink for internal navigation

Use anchors for external links, email, telephone, and WhatsApp

Keep environment-specific data outside the UI code

Never edit files inside dist

Never commit node_modules

Optimise images before adding them to public

Run lint and build checks before every merge

Test responsive behaviour after every layout change

🔭 Future Enhancements

Admin panel for website content

Supabase backend integration

Product and collection management

Dynamic brand pages

Careers management

Multilingual support

SEO metadata management

Analytics and conversion tracking

Automated image optimisation

Progressive product-gallery loading

CI/CD quality checks

📄 Ownership

This website was developed for ZEAL Creations.

Branding, business content, source code, and visual assets are proprietary unless otherwise stated. Reuse or distribution requires authorisation from the project owner.

📞 Contact

<div align="center">

ZEAL Creations

Tiruppur, Tamil Nadu, India



<br />



</div>
