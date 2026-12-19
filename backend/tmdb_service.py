import json
import os
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import urlopen

TMDB_BASE_URL = "https://api.themoviedb.org/3"


def _request_tmdb(path, extra_params=None):
    api_key = os.getenv("TMDB_API_KEY")

    if not api_key:
        raise RuntimeError("TMDB_API_KEY is missing from .env")

    params = {"api_key": api_key}

    if extra_params:
        params.update(extra_params)

    url = f"{TMDB_BASE_URL}{path}?{urlencode(params)}"

    try:
        with urlopen(url, timeout=10) as response:
            return json.load(response)
    except HTTPError as error:
        if error.code == 429:
            raise RuntimeError("TMDb rate limit reached. Try again soon.") from error
        raise RuntimeError(f"TMDb returned HTTP {error.code}.") from error
    except URLError as error:
        raise RuntimeError("Could not connect to TMDb.") from error


def search_movies(query):
    data = _request_tmdb("/search/movie", {"query": query})
    return data.get("results", [])


def get_movie_details(movie_id):
    return _request_tmdb(f"/movie/{movie_id}")