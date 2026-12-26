require('dotenv').config();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const express = require('express');
const sql = require('mssql');
const path = require('path');

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET environment variable is required');
  process.exit(1);
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'web')));

const config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER,
  database: process.env.DB_NAME,
  options: { trustServerCertificate: true }
};

let poolPromise = null;
function getPool() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(config).connect().catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Login required' });
  }
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) {
      return res.status(403).json({ error: `Only ${role}s can do this` });
    }
    next();
  };
}

app.get('/listings', async (req, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const pool = await getPool();
    const result = await pool.request()
      .input('search', sql.VarChar, `%${search}%`)
      .query(`
        SELECT l.id, l.title, l.price_ghs, u.name AS seller
        FROM listings l
        JOIN users u ON u.id = l.seller_id
        WHERE l.title LIKE @search
      `);
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.post('/listings', requireAuth, requireRole('seller'), async (req, res) => {
  try {
    const { title, price_ghs, stock } = req.body || {};
    const price = Number(price_ghs);
    const quantity = stock == null ? 1 : Number(stock);

    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'title is required' });
    }
    if (!Number.isFinite(price) || price <= 0) {
      return res.status(400).json({ error: 'price_ghs must be a number above 0' });
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      return res.status(400).json({ error: 'stock must be a whole number of 0 or more' });
    }

    const pool = await getPool();
    const result = await pool.request()
      .input('seller_id', sql.Int, req.user.id)
      .input('title', sql.VarChar(150), title.trim())
      .input('price_ghs', sql.Decimal(10, 2), price)
      .input('stock', sql.Int, quantity)
      .query(`
        INSERT INTO listings (seller_id, title, price_ghs, stock)
        OUTPUT INSERTED.id
        VALUES (@seller_id, @title, @price_ghs, @stock)
      `);

    res.status(201).json({ id: result.recordset[0].id, title: title.trim() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.post('/register', async (req, res) => {
  try {
    const { phone, name, role, password } = req.body || {};

    if (
      typeof phone !== 'string' || !phone.trim() ||
      typeof name !== 'string' || !name.trim() ||
      typeof role !== 'string' ||
      typeof password !== 'string'
    ) {
      return res.status(400).json({ error: 'phone, name, role and password are required' });
    }
    const cleanPhone = phone.trim();
    const cleanName = name.trim();
    if (!['buyer', 'seller', 'rider'].includes(role)) {
      return res.status(400).json({ error: 'role must be buyer, seller or rider' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'password must be at least 6 characters' });
    }

    const hash = await bcrypt.hash(password, 10);

    const pool = await getPool();
    const result = await pool.request()
      .input('phone', sql.VarChar(15), cleanPhone)
      .input('name', sql.VarChar(100), cleanName)
      .input('role', sql.VarChar(10), role)
      .input('hash', sql.VarChar(100), hash)
      .query(`
        INSERT INTO users (phone, name, role, password_hash)
        OUTPUT INSERTED.id
        VALUES (@phone, @name, @role, @hash)
      `);

    res.status(201).json({ id: result.recordset[0].id, name: cleanName, role });
  } catch (err) {
    if (err.number === 2627 || err.number === 2601) {
      return res.status(409).json({ error: 'That phone number is already registered' });
    }
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.post('/login', async (req, res) => {
  try {
    const { phone, password } = req.body || {};

    if (typeof phone !== 'string' || !phone.trim() || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'phone and password are required' });
    }

    const pool = await getPool();
    const result = await pool.request()
      .input('phone', sql.VarChar(15), phone.trim())
      .query('SELECT id, name, role, password_hash FROM users WHERE phone = @phone');

    const user = result.recordset[0];
    const passwordOk = user && user.password_hash &&
      await bcrypt.compare(password, user.password_hash);

    if (!passwordOk) {
      return res.status(401).json({ error: 'Wrong phone or password' });
    }

    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({ token, user: { id: user.id, name: user.name, role: user.role } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`API running on http://localhost:${port}`));
