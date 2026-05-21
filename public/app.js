let isLoginMode = true;
let socket = null;
let currentUser = null;

// Элементы UI
const authCard = document.getElementById('auth-card');
const chatCard = document.getElementById('chat-card');
const authTitle = document.getElementById('auth-title');
const authBtn = document.getElementById('auth-btn');
const authSwitchText = document.getElementById('auth-switch-text');
const authSwitchBtn = document.getElementById('auth-switch-btn');
const usernameInput = document.getElementById('username-input');
const passwordInput = document.getElementById('password-input');
const messagesBox = document.getElementById('messages-box');
const messageForm = document.getElementById('message-form');
const messageInput = document.getElementById('message-input');
const currentUserSpan = document.getElementById('current-user');
const logoutBtn = document.getElementById('logout-btn');

// Переключение между Входом и Регистрацией
authSwitchBtn.addEventListener('click', () => {
    isLoginMode = !isLoginMode;
    if (isLoginMode) {
        authTitle.innerText = "Войти в Мессенджер";
        authBtn.innerText = "Войти";
        authSwitchText.innerText = "Нет аккаунта?";
        authSwitchBtn.innerText = "Зарегистрироваться";
    } else {
        authTitle.innerText = "Регистрация";
        authBtn.innerText = "Создать аккаунт";
        authSwitchText.innerText = "Уже есть аккаунт?";
        authSwitchBtn.innerText = "Войти";
    }
});

// Кнопка авторизации
authBtn.addEventListener('click', async () => {
    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username || !password) return alert('Заполните все поля!');

    const endpoint = isLoginMode ? '/api/login' : '/api/register';
    
    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Что-то пошло не так');
        }

        if (isLoginMode) {
            localStorage.setItem('token', data.token);
            localStorage.setItem('username', data.username);
            startChat(data.token, data.username);
        } else {
            alert('Регистрация успешна! Теперь вы можете войти.');
            isLoginMode = true;
            authSwitchBtn.click(); // переключаем на форму входа
        }
    } catch (err) {
        alert(err.message);
    }
});

// Запуск чата (соединение по веб-сокетам)
function startChat(token, username) {
    currentUser = username;
    currentUserSpan.innerText = username;

    authCard.classList.add('hidden');
    chatCard.classList.remove('hidden');

    // Подключаемся к WebSocket с передачей токена
    socket = io({ auth: { token } });

    // При получении истории чата
    socket.on('history', (messages) => {
        messagesBox.innerHTML = '';
        messages.forEach(appendMessage);
        scrollToBottom();
    });

    // При получении нового сообщения
    socket.on('message', (msg) => {
        appendMessage(msg);
        scrollToBottom();
    });

    socket.on('connect_error', () => {
        alert('Ошибка авторизации. Войдите заново.');
        logout();
    });
}

// Рендер сообщения в окно чата
function appendMessage(msg) {
    const isMyMessage = msg.username === currentUser;
    const msgElement = document.createElement('div');
    msgElement.className = `flex flex-col ${isMyMessage ? 'items-end' : 'items-start'}`;

    msgElement.innerHTML = `
        <div class="max-w-xs md:max-w-md rounded-2xl px-4 py-2.5 shadow-sm text-sm ${
            isMyMessage 
                ? 'bg-blue-600 text-white rounded-tr-none' 
                : 'bg-white text-slate-800 border rounded-tl-none'
        }">
            <p class="font-bold text-xs ${isMyMessage ? 'text-blue-200' : 'text-blue-600'} mb-1">${msg.username}</p>
            <p class="break-words">${escapeHTML(msg.text)}</p>
            <p class="text-[10px] text-right mt-1 ${isMyMessage ? 'text-blue-200' : 'text-slate-400'}">${msg.time}</p>
        </div>
    `;
    messagesBox.appendChild(msgElement);
}

// Отправка формы (сообщения)
messageForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = messageInput.value.trim();
    if (!text) return;

    socket.emit('sendMessage', text);
    messageInput.value = '';
});

// Кнопка Выхода
logoutBtn.addEventListener('click', logout);

function logout() {
    localStorage.clear();
    if (socket) socket.disconnect();
    chatCard.classList.add('hidden');
    authCard.classList.remove('hidden');
}

// Авто-вход, если токен сохранен
const savedToken = localStorage.getItem('token');
const savedUsername = localStorage.getItem('username');
if (savedToken && savedUsername) {
    startChat(savedToken, savedUsername);
}

function scrollToBottom() {
    messagesBox.scrollTop = messagesBox.scrollHeight;
}

function escapeHTML(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}