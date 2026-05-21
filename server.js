const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs').promises;
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const JWT_SECRET = 'super-secret-key-12345';
const DB_FILE = path.join(__dirname, 'db.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Инициализация базы данных (простой JSON файл)
async function initDb() {
    try {
        await fs.access(DB_FILE);
    } catch {
        await fs.writeFile(DB_FILE, JSON.stringify({ users: [], messages: [] }, null, 2));
    }
}

async function getDb() {
    const data = await fs.readFile(DB_FILE, 'utf-8');
    return JSON.parse(data);
}

async function saveDb(data) {
    await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2));
}

// Регистрация нового пользователя
app.post('/api/register', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Заполните все поля' });

    const db = await getDb();
    const userExists = db.users.find(u => u.username.toLowerCase() === username.toLowerCase());
    if (userExists) return res.status(400).json({ error: 'Пользователь уже существует' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = { id: Date.now().toString(), username, password: hashedPassword };
    
    db.users.push(newUser);
    await saveDb(db);

    res.json({ success: true });
});

// Авторизация (Вход)
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    const db = await getDb();
    
    const user = db.users.find(u => u.username.toLowerCase() === username.toLowerCase());
    if (!user) return res.status(400).json({ error: 'Неверное имя пользователя или пароль' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ error: 'Неверное имя пользователя или пароль' });

    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, username: user.username });
});

// Работа с сокетами (чат в реальном времени)
io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error('Auth error'));
    
    jwt.verify(token, JWT_SECRET, (err, decoded) => {
        if (err) return next(new Error('Auth error'));
        socket.user = decoded;
        next();
    });
});

io.on('connection', async (socket) => {
    console.log(`Пользователь ${socket.user.username} подключился`);

    // Отправляем историю сообщений новому клиенту
    const db = await getDb();
    socket.emit('history', db.messages);

    // Слушаем новые сообщения
    socket.on('sendMessage', async (text) => {
        if (!text.trim()) return;

        const db = await getDb();
        const newMessage = {
            id: Date.now().toString(),
            username: socket.user.username,
            text,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };

        db.messages.push(newMessage);
        // Храним только последние 100 сообщений
        if (db.messages.length > 100) db.messages.shift();
        await saveDb(db);

        io.emit('message', newMessage); // Рассылаем сообщение ВСЕМ подключенным
    });

    socket.on('disconnect', () => {
        console.log(`Пользователь ${socket.user.username} отключился`);
    });
});

// Запуск сервера
initDb().then(() => {
    server.listen(PORT, () => {
        console.log(`Сервер запущен на http://localhost:${PORT}`);
    });
});
