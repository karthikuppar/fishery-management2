import asyncpg

from constants import PG_DB, PG_HOST, PG_PASSWORD, PG_PORT, PG_USER

class PostgresDB:
    pool: asyncpg.Pool | None = None

    @classmethod
    async def connect(cls):
        if cls.pool is not None:
            return

        cls.pool = await asyncpg.create_pool(
            user=PG_USER,
            password=PG_PASSWORD,
            database=PG_DB,
            host=PG_HOST,
            port=PG_PORT,
            min_size=1,
            max_size=5
        )
