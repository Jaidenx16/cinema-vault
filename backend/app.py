import os
import re

from dotenv import load_dotenv
from flask import Flask, request
from flask_login import (
    LoginManager,
    current_user,
    login_required,
    login_user,
    logout_user,
)
from sqlalchemy import URL, text
from extensions import bcrypt, db
from models import CollectionItem, Movie, User
from tmdb_service import get_movie_details, search_movies
load_dotenv()

app = Flask(__name__)
app.config["SQLALCHEMY_DATABASE_URI"] = URL.create(
    "postgresql+psycopg",
    username=os.getenv("DB_USER"),
    password=os.getenv("DB_PASSWORD"),
    host=os.getenv("DB_HOST"),
    port=int(os.getenv("DB_PORT", "5432")),
    database=os.getenv("DB_NAME"),
)
app.config["SECRET_KEY"] = os.getenv("SECRET_KEY")

db.init_app(app)
bcrypt.init_app(app)

login_manager = LoginManager()
login_manager.init_app(app)


@login_manager.user_loader
def load_user(user_id):
    try:
        user_id = int(user_id)
    except (TypeError, ValueError):
        return None

    return db.session.get(User, user_id)


@app.get("/api/auth/me")
@login_required
def current_session():
    return {
        "user": {
            "id": current_user.id,
            "username": current_user.username,
        }
    }


@app.post("/api/auth/register")
def register():
    data = request.get_json(silent=True) or {}
    username = data.get("username")
    password = data.get("password")

    if not isinstance(username, str) or not isinstance(password, str):
        return {"error": "Username and password are required."}, 400

    username = username.strip().lower()

    if not username:
        return {"error": "Username cannot be empty."}, 400

    if len(username) > 80:
        return {"error": "Username must be 80 characters or fewer."}, 400

    password_length = len(password.encode("utf-8"))

    if password_length < 8:
        return {"error": "Password must be at least 8 bytes."}, 400

    if password_length > 72:
        return {"error": "Password must be 72 bytes or fewer."}, 400

    existing_user = db.session.execute(
        db.select(User).where(User.username == username)
    ).scalar_one_or_none()

    if existing_user:
        return {"error": "That username is already taken."}, 409

    password_hash = bcrypt.generate_password_hash(password).decode("utf-8")
    user = User(username=username, password_hash=password_hash)

    db.session.add(user)
    db.session.commit()
    login_user(user)

    return {
        "user": {
            "id": user.id,
            "username": user.username,
        }
    }, 201


@app.post("/api/auth/login")
def login():
    data = request.get_json(silent=True) or {}
    username = data.get("username")
    password = data.get("password")

    if not isinstance(username, str) or not isinstance(password, str):
        return {"error": "Username and password are required."}, 400

    username = username.strip().lower()

    user = db.session.execute(
        db.select(User).where(User.username == username)
    ).scalar_one_or_none()

    if user is None or not bcrypt.check_password_hash(user.password_hash, password):
        return {"error": "Invalid username or password."}, 401

    login_user(user)

    return {
        "user": {
            "id": user.id,
            "username": user.username,
        }
    }


@login_manager.unauthorized_handler
def unauthorized():
    return {"error": "Authentication required."}, 401


@app.post("/api/auth/logout")
@login_required
def logout():
    logout_user()
    return {"message": "Logged out."}


@app.get("/")
def home():
    return {"message": "Cinema Vault API is running"}


@app.get("/health/db")
def database_health():
    db.session.execute(text("SELECT 1"))
    return {"database": "connected"}



@app.get("/api/movies/search")
def movie_search():
    query = request.args.get("q", "").strip()

    if not query:
        return {"error": "Enter a movie title using the q parameter."}, 400

    try:
        tmdb_results = search_movies(query)
    except RuntimeError as error:
        return {"error": str(error)}, 502

    results = []

    for movie in tmdb_results:
        release_date = movie.get("release_date") or ""

        results.append({
            "external_api_id": str(movie["id"]),
            "title": movie.get("title"),
            "release_year": release_date[:4] or None,
            "poster_path": movie.get("poster_path"),
            "description": movie.get("overview"),
            "genre_ids": movie.get("genre_ids", []),
        })

    return {"results": results}
    

def movie_to_dict(movie):
    return {
        "id": movie.id,
        "external_api_id": movie.external_api_id,
        "title": movie.title,
        "release_year": movie.release_year,
        "poster_url": movie.poster_url,
        "description": movie.description,
        "genres": movie.genres

    }







@app.post("/api/movies/import")
def import_movie():
    data = request.get_json(silent=True) or {}

    try:
        tmdb_id = int(data.get("tmdb_id"))
    except (TypeError, ValueError):
        return {"error": "tmdb_id must be a number."}, 400

    if tmdb_id < 1:
        return {"error": "tmdb_id must be greater than zero."}, 400

    try:
        details = get_movie_details(tmdb_id)
    except RuntimeError as error:
        return {"error": str(error)}, 502

    external_api_id = str(details["id"])
    movie = db.session.execute(
        db.select(Movie).where(
            Movie.api_source == "tmdb",
            Movie.external_api_id == external_api_id,
        )
    ).scalar_one_or_none()

    is_new = movie is None
    release_date = details.get("release_date") or ""
    year_text = release_date[:4]
    poster_path = details.get("poster_path")

    movie_data = {
        "title": details.get("title"),
        "poster_url": (
            f"https://image.tmdb.org/t/p/w500{poster_path}"
            if poster_path
            else None
        ),
        "release_year": int(year_text) if year_text.isdigit() else None,
        "genres": [
            genre["name"]
            for genre in details.get("genres", [])
            if genre.get("name")
        ],
        "description": details.get("overview"),
    }

    if is_new:
        movie = Movie(
            api_source="tmdb",
            external_api_id=external_api_id,
            **movie_data,
        )
        db.session.add(movie)
    else:
        for field, value in movie_data.items():
            setattr(movie, field, value)

    db.session.commit()

    return {"movie": movie_to_dict(movie)}, 201 if is_new else 200


@app.get("/api/movies")
def list_movies():
    movies = db.session.execute(
        db.select(Movie).order_by(Movie.title)
    ).scalars().all()

    return {"movies": [movie_to_dict(movie) for movie in movies]}











@app.get("/api/movies/<int:movie_id>")
def get_movie(movie_id):
    movie = db.session.get(Movie, movie_id)

    if movie is None:
        return {"error": "Movie not found."}, 404

    return {"movie": movie_to_dict(movie)}



@app.put("/api/movies/<int:movie_id>")
def refresh_movie(movie_id):
    movie = db.session.get(Movie, movie_id)

    if movie is None:
        return {"error": "Movie not found."}, 404

    try:
        details = get_movie_details(int(movie.external_api_id))
    except RuntimeError as error:
        return {"error": str(error)}, 502

    release_date = details.get("release_date") or ""
    year_text = release_date[:4]
    poster_path = details.get("poster_path")

    movie.title = details.get("title")
    movie.poster_url = (
        f"https://image.tmdb.org/t/p/w500{poster_path}"
        if poster_path
        else None
    )
    movie.release_year = int(year_text) if year_text.isdigit() else None
    movie.genres = [
        genre["name"]
        for genre in details.get("genres", [])
        if genre.get("name")
    ]
    movie.description = details.get("overview")

    db.session.commit()

    return {"movie": movie_to_dict(movie)}



@app.delete("/api/movies/<int:movie_id>")
def delete_movie(movie_id):
    movie = db.session.get(Movie, movie_id)

    if movie is None:
        return {"error": "Movie not found."}, 404

    if movie.collection_items:
        return {
            "error": "Remove this movie from all collections before deleting it."
        }, 409

    db.session.delete(movie)
    db.session.commit()

    return {"message": "Movie deleted."}


@app.get("/api/collection-items")
@login_required
def list_collection_items():
    items = db.session.execute(
        db.select(CollectionItem)
        .where(CollectionItem.user_id == current_user.id)
        .order_by(CollectionItem.rank)
    ).scalars().all()

    return {
        "collection_items": [
            {
                "id": item.id,
                "movie": movie_to_dict(item.movie),
                "watch_status": item.watch_status,
                "rating": item.rating,
                "rank": item.rank,
                "cover_background_color": item.cover_background_color,
                "cover_title_text": item.cover_title_text,
                "cover_shapes": item.cover_shapes,
            }
            for item in items
        ]
    }


@app.get("/api/collection-items/<int:item_id>")
@login_required
def get_collection_item(item_id):
    item = db.session.execute(
        db.select(CollectionItem).where(
            CollectionItem.id == item_id,
            CollectionItem.user_id == current_user.id,
        )
    ).scalar_one_or_none()

    if item is None:
        return {"error": "Collection item not found."}, 404

    return {
        "collection_item": {
            "id": item.id,
            "movie": movie_to_dict(item.movie),
            "watch_status": item.watch_status,
            "rating": item.rating,
            "rank": item.rank,
            "cover_background_color": item.cover_background_color,
            "cover_title_text": item.cover_title_text,
            "cover_shapes": item.cover_shapes,
        }
    }


@app.post("/api/collection-items")
@login_required
def create_collection_item():
    data = request.get_json(silent=True) or {}

    try:
        movie_id = int(data.get("movie_id"))
    except (TypeError, ValueError):
        return {"error": "movie_id must be a number."}, 400

    if movie_id < 1:
        return {"error": "movie_id must be greater than zero."}, 400

    movie = db.session.get(Movie, movie_id)

    if movie is None:
        return {"error": "Movie not found."}, 404

    existing_item = db.session.execute(
        db.select(CollectionItem).where(
            CollectionItem.user_id == current_user.id,
            CollectionItem.movie_id == movie_id,
        )
    ).scalar_one_or_none()

    if existing_item:
        return {"error": "That movie is already in your collection."}, 409

    watch_status = data.get("watch_status", "want_to_watch")
    allowed_statuses = {"want_to_watch", "in_progress", "watched"}

    if watch_status not in allowed_statuses:
        return {"error": "Invalid watch_status."}, 400

    rating = data.get("rating")

    if rating is not None:
        if not isinstance(rating, int) or isinstance(rating, bool):
            return {"error": "rating must be a whole number from 1 to 5."}, 400

        if not 1 <= rating <= 5:
            return {"error": "rating must be from 1 to 5."}, 400

    rank = max(
        (item.rank for item in current_user.collection_items),
        default=0,
    ) + 1

    item = CollectionItem(
        user_id=current_user.id,
        movie_id=movie_id,
        watch_status=watch_status,
        rating=rating,
        rank=rank,
    )

    db.session.add(item)
    db.session.commit()

    return {
        "collection_item": {
            "id": item.id,
            "movie": movie_to_dict(movie),
            "watch_status": item.watch_status,
            "rating": item.rating,
            "rank": item.rank,
            "cover_background_color": item.cover_background_color,
            "cover_title_text": item.cover_title_text,
            "cover_shapes": item.cover_shapes,
        }
    }, 201


@app.patch("/api/collection-items/<int:item_id>")
@login_required
def update_collection_item(item_id):
    item = db.session.execute(
        db.select(CollectionItem).where(
            CollectionItem.id == item_id,
            CollectionItem.user_id == current_user.id,
        )
    ).scalar_one_or_none()

    if item is None:
        return {"error": "Collection item not found."}, 404

    data = request.get_json(silent=True) or {}
    editable_fields = {
        "watch_status",
        "rating",
        "cover_background_color",
        "cover_title_text",
        "cover_shapes",
    }

    if not editable_fields.intersection(data):
        return {"error": "Provide a collection field to update."}, 400

    if "watch_status" in data:
        allowed_statuses = {"want_to_watch", "in_progress", "watched"}

        if data["watch_status"] not in allowed_statuses:
            return {"error": "Invalid watch_status."}, 400

        item.watch_status = data["watch_status"]

    if "rating" in data:
        rating = data["rating"]

        if rating is not None:
            if not isinstance(rating, int) or isinstance(rating, bool):
                return {"error": "rating must be a whole number from 1 to 5."}, 400

            if not 1 <= rating <= 5:
                return {"error": "rating must be from 1 to 5."}, 400

        item.rating = rating

    if "cover_background_color" in data:
        color = data["cover_background_color"]
        if not isinstance(color, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
            return {"error": "Background color must be a hex color like #336699."}, 400
        item.cover_background_color = color

    if "cover_title_text" in data:
        title_text = data["cover_title_text"]
        if title_text is not None and not isinstance(title_text, str):
            return {"error": "Cover title must be text."}, 400
        if title_text is not None and len(title_text) > 255:
            return {"error": "Cover title must be 255 characters or fewer."}, 400
        item.cover_title_text = title_text.strip() if title_text else None

    if "cover_shapes" in data:
        drawing = data["cover_shapes"]
        if (
            not isinstance(drawing, list)
            or len(drawing) > 1
            or any(
                not isinstance(image_data, str)
                or not image_data.startswith("data:image/png;base64,")
                or len(image_data) > 1_000_000
                for image_data in drawing
            )
        ):
            return {"error": "Cover drawing must be a PNG image smaller than 1 MB."}, 400
        item.cover_shapes = drawing

    db.session.commit()

    return {
        "collection_item": {
            "id": item.id,
            "movie": movie_to_dict(item.movie),
            "watch_status": item.watch_status,
            "rating": item.rating,
            "rank": item.rank,
            "cover_background_color": item.cover_background_color,
            "cover_title_text": item.cover_title_text,
            "cover_shapes": item.cover_shapes,
        }
    }


@app.post("/api/collection-items/<int:item_id>/move")
@login_required
def move_collection_item(item_id):
    item = db.session.execute(
        db.select(CollectionItem).where(
            CollectionItem.id == item_id,
            CollectionItem.user_id == current_user.id,
        )
    ).scalar_one_or_none()

    if item is None:
        return {"error": "Collection item not found."}, 404

    data = request.get_json(silent=True) or {}
    direction = data.get("direction")

    if direction not in {"up", "down"}:
        return {"error": "direction must be 'up' or 'down'."}, 400

    items = db.session.execute(
        db.select(CollectionItem)
        .where(CollectionItem.user_id == current_user.id)
        .order_by(CollectionItem.rank)
    ).scalars().all()

    current_index = items.index(item)
    neighbor_index = current_index - 1 if direction == "up" else current_index + 1

    if neighbor_index < 0 or neighbor_index >= len(items):
        return {"error": f"Cannot move {direction}; item is already at that end."}, 400

    items[current_index], items[neighbor_index] = (
        items[neighbor_index],
        items[current_index],
    )

    for new_rank, collection_item in enumerate(items, start=1):
        collection_item.rank = new_rank

    db.session.commit()

    return {"message": "Collection item moved.", "rank": item.rank}


@app.delete("/api/collection-items/<int:item_id>")
@login_required
def delete_collection_item(item_id):
    item = db.session.execute(
        db.select(CollectionItem).where(
            CollectionItem.id == item_id,
            CollectionItem.user_id == current_user.id,
        )
    ).scalar_one_or_none()

    if item is None:
        return {"error": "Collection item not found."}, 404

    db.session.delete(item)
    db.session.flush()

    remaining_items = db.session.execute(
        db.select(CollectionItem)
        .where(CollectionItem.user_id == current_user.id)
        .order_by(CollectionItem.rank)
    ).scalars().all()

    for new_rank, remaining_item in enumerate(remaining_items, start=1):
        remaining_item.rank = new_rank

    db.session.commit()

    return {"message": "Collection item deleted."}


if __name__ == "__main__":
    app.run(debug=True)

