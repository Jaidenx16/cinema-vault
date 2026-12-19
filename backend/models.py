from extensions import db
from flask_login import UserMixin


class User(UserMixin, db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)

    collection_items = db.relationship(
        "CollectionItem",
        back_populates="user",
        cascade="all, delete-orphan",
    )


class Movie(db.Model):
    __tablename__ = "movies"
    __table_args__ = (
        db.UniqueConstraint(
            "api_source",
            "external_api_id",
            name="uq_movies_api_source_external_id",
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    api_source = db.Column(db.String(50), nullable=False)
    external_api_id = db.Column(db.String(100), nullable=False)
    title = db.Column(db.String(255), nullable=False)
    poster_url = db.Column(db.Text)
    release_year = db.Column(db.SmallInteger)
    genres = db.Column(db.JSON, nullable=False, default=list)
    description = db.Column(db.Text)

    collection_items = db.relationship("CollectionItem", back_populates="movie")


class CollectionItem(db.Model):
    __tablename__ = "collection_items"
    __table_args__ = (
        db.UniqueConstraint("user_id", "movie_id", name="uq_collection_user_movie"),
        db.CheckConstraint(
            "watch_status IN ('want_to_watch', 'in_progress', 'watched')",
            name="ck_collection_items_watch_status",
        ),
        db.CheckConstraint(
            "rating IS NULL OR (rating >= 1 AND rating <= 5)",
            name="ck_collection_items_rating",
        ),
        db.CheckConstraint("rank >= 1", name="ck_collection_items_rank"),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    movie_id = db.Column(
        db.Integer,
        db.ForeignKey("movies.id", ondelete="RESTRICT"),
        nullable=False,
    )
    watch_status = db.Column(
        db.String(20), nullable=False, default="want_to_watch"
    )
    rating = db.Column(db.SmallInteger)
    rank = db.Column(db.Integer, nullable=False, default=1)
    cover_background_color = db.Column(
        db.String(7), nullable=False, default="#1E1E1E"
    )
    cover_title_text = db.Column(db.String(255))
    cover_shapes = db.Column(db.JSON, nullable=False, default=list)

    user = db.relationship("User", back_populates="collection_items")
    movie = db.relationship("Movie", back_populates="collection_items")
