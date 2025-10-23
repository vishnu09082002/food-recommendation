# Food Recommender (Interview Demo)

This is a full-stack MERN-style demo project intended to showcase:
- A clean React frontend (Vite)
- A Node/Express backend with a rule-based recommendation engine
- Easy-to-seed data and optional MongoDB support
- Clear README and Dockerfiles to run locally or deploy

## Quick start (local)

### Backend
1. Open terminal and go to `backend`
2. `npm install`
3. Set `MONGODB_URI` in `.env` if you want to use MongoDB (optional)
4. `npm run dev` (requires nodemon) or `npm start`

### Frontend
1. Open terminal and go to `frontend`
2. `npm install`
3. Create `.env` with `VITE_API_BASE=http://localhost:5000`
4. `npm run dev` and open the shown URL

## Deploy
- Frontend: Deploy to Netlify / Vercel. Build command: `npm run build`, publish `dist/`.
  Make sure to set `VITE_API_BASE` in Netlify environment variables to your backend URL.
- Backend: Deploy to Render / Railway / Heroku. Provide `MONGODB_URI` if using MongoDB.

## Notes
- Recommendation engine is rule-based and intentionally simple so you can explain the logic in interviews.
- You can extend the rules or plug in a nutrition API later.
