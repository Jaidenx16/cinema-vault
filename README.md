# Cinema Vault

Cinema Vault lets users search for movies, save them to a ranked collection, track watch status and ratings, and paint custom covers.

Built with React, Flask, PostgreSQL, SQLAlchemy, Flask-Login, Flask-Bcrypt, and TMDb.

## Setup

You need Python, Node.js/npm, PostgreSQL, and a TMDb API key.

### Database and settings

Create the database if it does not already exist:

```bash
sudo -u postgres psql
```

In the PostgreSQL prompt, enter:

```sql
CREATE ROLE cinema_vault_user WITH LOGIN PASSWORD 'your_private_password';
CREATE DATABASE cinema_vault OWNER cinema_vault_user;
\q
```

From the project folder, copy `.env.example` to `.env`. Add your database password and TMDb API key to `.env`. Generate a Flask secret key with:

```bash
python3 -c "import secrets; print(secrets.token_hex(32))"
```

Put the generated value in `SECRET_KEY`. Keep `.env` private.

### Start Flask

In one terminal:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python create_tables.py
python app.py
```

### Start React

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the address Vite prints, usually `http://localhost:5173`.

## Use the app

Create an account, search for a movie, and add it to your collection. Set its watch status or rating, use the arrows to rank it, or choose **Paint cover** to draw and save a custom cover. The cover toggle switches between the TMDb poster and your painting.

## API routes

Collection routes require a signed-in user. Send JSON requests with `Content-Type: application/json`.

**Authentication**

- `GET /api/auth/me`
- `POST /api/auth/register` — `{"username":"name","password":"password123"}`
- `POST /api/auth/login`
- `POST /api/auth/logout`

**Movies**

- `GET /api/movies/search?q=matrix`
- `POST /api/movies/import` — `{"tmdb_id":603}`
- `GET /api/movies` and `GET /api/movies/<id>`
- `PUT /api/movies/<id>` — refresh from TMDb
- `DELETE /api/movies/<id>`

**Collection**

- `GET /api/collection-items`
- `POST /api/collection-items` — `{"movie_id":1}`
- `GET /api/collection-items/<id>`
- `PATCH /api/collection-items/<id>` — update status, rating, or cover settings
- `POST /api/collection-items/<id>/move` — `{"direction":"up"}` or `{"direction":"down"}`
- `DELETE /api/collection-items/<id>`

Use Postman with base URL `http://127.0.0.1:5000`. Log in first to test collection routes; Postman needs to keep the session cookie.

## Screenshots

### Desktop collection

![Cinema Vault desktop collection](docs/screenshots/collection-desktop.png)

### Mobile collection

![Cinema Vault mobile collection](docs/screenshots/collection-mobile.png)

### Cover editor

![Cinema Vault cover editor](docs/screenshots/cover-editor.png)

## TMDb credit

This product uses the TMDB API but is not endorsed or certified by TMDB.
