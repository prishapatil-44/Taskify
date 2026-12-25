const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const path = require('path');
const db = require('./db');

require('dotenv').config();

const app = express();
app.set('trust proxy', 1);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: 'auto',
        maxAge: 24 * 60 * 60 * 1000
    }
}));

app.use(express.static(path.join(__dirname, 'public')));

// AUTHENTICATION
function auth(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({
            message: 'Please login first'
        });
    }
    next();
}

// REGISTER
app.post('/api/register', async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password || password.length < 8) {
            return res.status(400).json({
                message: 'Enter valid details. Password must be at least 8 characters.'
            });
        }

        const hashed = await bcrypt.hash(password, 10);

        await db.execute(
            'INSERT INTO users (name,email,password) VALUES (?,?,?)',
            [name, email, hashed]
        );

        res.json({ message: 'Registration successful!' });

    } catch (error) {
        res.status(400).json({
            message: 'Email already registered or invalid details.'
        });
    }
});

// LOGIN
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        const [rows] = await db.execute(
            'SELECT * FROM users WHERE email = ?',
            [email]
        );

        if (!rows.length ||
            !(await bcrypt.compare(password, rows[0].password))) {
            return res.status(401).json({
                message: 'Invalid email or password'
            });
        }

        req.session.user = {
            id: rows[0].user_id,
            name: rows[0].name
        };

        res.json({
            message: 'Login successful',
            name: rows[0].name
        });

    } catch (error) {
        res.status(500).json({ message: 'Login failed' });
    }
});

// CHECK USER
app.get('/api/me', auth, (req, res) => {
    res.json(req.session.user);
});

// LOGOUT
app.post('/api/logout', (req, res) => {
    req.session.destroy(() => {
        res.json({ message: 'Logged out successfully' });
    });
});

// GET TASKS
app.get('/api/tasks', auth, async (req, res) => {
    try {
        const [tasks] = await db.execute(
            `SELECT id AS task_id, title, description,
             status, priority, due_date, created_at
             FROM tasks
             WHERE user_id = ?
             ORDER BY created_at DESC`,
            [req.session.user.id]
        );

        res.json(tasks);

    } catch (error) {
        res.status(500).json({ message: 'Unable to fetch tasks' });
    }
});

// ADD TASK
app.post('/api/tasks', auth, async (req, res) => {
    const connection = await db.getConnection();

    try {
        const {
            title, description, priority,
            due_date, reminder_time
        } = req.body;

        if (!title || !title.trim()) {
            return res.status(400).json({
                message: 'Task title is required'
            });
        }

        await connection.beginTransaction();

        const [result] = await connection.execute(
            `INSERT INTO tasks
            (user_id,title,description,priority,due_date)
            VALUES (?,?,?,?,?)`,
            [
                req.session.user.id,
                title.trim(),
                description || '',
                priority || 'Medium',
                due_date || null
            ]
        );

        if (reminder_time) {
            await connection.execute(
                `INSERT INTO reminders
                (task_id,reminder_time)
                VALUES (?,?)`,
                [result.insertId, reminder_time]
            );
        }

        await connection.commit();

        res.json({ message: 'Task added successfully!' });

    } catch (error) {
        await connection.rollback();
        res.status(500).json({ message: 'Unable to add task' });

    } finally {
        connection.release();
    }
});

// UPDATE TASK
app.put('/api/tasks/:id', auth, async (req, res) => {
    try {
        const {
            title, description, priority,
            due_date, status
        } = req.body;

        const [result] = await db.execute(
            `UPDATE tasks
             SET title=?, description=?, priority=?,
             due_date=?, status=?
             WHERE id=? AND user_id=?`,
            [
                title,
                description || '',
                priority,
                due_date || null,
                status,
                req.params.id,
                req.session.user.id
            ]
        );

        if (!result.affectedRows) {
            return res.status(404).json({
                message: 'Task not found'
            });
        }

        res.json({ message: 'Task updated successfully!' });

    } catch (error) {
        res.status(500).json({ message: 'Update failed' });
    }
});

// DELETE TASK
app.delete('/api/tasks/:id', auth, async (req, res) => {
    try {
        const [result] = await db.execute(
            'DELETE FROM tasks WHERE id=? AND user_id=?',
            [req.params.id, req.session.user.id]
        );

        if (!result.affectedRows) {
            return res.status(404).json({
                message: 'Task not found'
            });
        }

        res.json({ message: 'Task deleted successfully!' });

    } catch (error) {
        res.status(500).json({ message: 'Delete failed' });
    }
});

// GET REMINDERS
app.get('/api/reminders', auth, async (req, res) => {
    try {
        const [rows] = await db.execute(
            `SELECT r.reminder_id, r.reminder_time,
             r.reminder_status, t.title
             FROM reminders r
             JOIN tasks t ON r.task_id = t.id
             WHERE t.user_id = ?
             ORDER BY r.reminder_time`,
            [req.session.user.id]
        );

        res.json(rows);

    } catch (error) {
        res.status(500).json({
            message: 'Unable to fetch reminders'
        });
    }
});

// START SERVER
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
