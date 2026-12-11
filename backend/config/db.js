const { Pool } = require('pg');

const pool = new Pool(
  process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false },
        connectionTimeoutMillis: 10000,   // si la base no responde, falla en 10 s en vez de quedarse esperando para siempre
      }
    : {
        host:     process.env.DB_HOST     || 'localhost',
        port:     process.env.DB_PORT     || 5432,
        database: process.env.DB_NAME     || 'yerbateras',
        user:     process.env.DB_USER     || 'postgres',
        password: process.env.DB_PASS     || '',
        connectionTimeoutMillis: 10000,
      }
);

pool.on('error', (err) => console.error('PostgreSQL error:', err));
module.exports = pool;