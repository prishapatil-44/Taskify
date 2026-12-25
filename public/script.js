let allTasks = [];
let notifiedReminders = new Set();

async function api(url, method = 'GET', data = null) {
    const options = {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin'
    };

    if (data) options.body = JSON.stringify(data);

    const response = await fetch(url, options);
    const result = await response.json();

    if (!response.ok) throw new Error(result.message);

    return result;
}

function showMessage(message) {
    alert(message);
}

function showLogin() {
    document.getElementById('registerBox').classList.add('hidden');
    document.getElementById('loginBox').classList.remove('hidden');
}

function showRegister() {
    document.getElementById('loginBox').classList.add('hidden');
    document.getElementById('registerBox').classList.remove('hidden');
}

async function register() {
    try {
        const data = {
            name: document.getElementById('regName').value,
            email: document.getElementById('regEmail').value,
            password: document.getElementById('regPassword').value
        };

        const result = await api('/api/register', 'POST', data);

        showMessage(result.message);
        showLogin();

    } catch (error) {
        showMessage(error.message);
    }
}

async function login() {
    try {
        const data = {
            email: document.getElementById('loginEmail').value,
            password: document.getElementById('loginPassword').value
        };

        await api('/api/login', 'POST', data);

        await loadDashboard();

    } catch (error) {
        showMessage(error.message);
    }
}

async function logout() {
    await api('/api/logout', 'POST');

    document.getElementById('dashboard').classList.add('hidden');
    document.getElementById('authSection').classList.remove('hidden');
    showLogin();
}

async function loadDashboard() {
    try {
        const user = await api('/api/me');

        document.getElementById('authSection').classList.add('hidden');
        document.getElementById('dashboard').classList.remove('hidden');

        document.getElementById('welcome').textContent =
            'Hello, ' + user.name + ' ♡';

        await loadTasks();
        await loadReminders();

    } catch (error) {
        document.getElementById('authSection').classList.remove('hidden');
        document.getElementById('dashboard').classList.add('hidden');
    }
}

async function addTask() {
    try {
        const title = document.getElementById('taskTitle').value;

        const data = {
            title,
            description: document.getElementById('taskDescription').value,
            priority: document.getElementById('priority').value,
            due_date: document.getElementById('dueDate').value || null,
            reminder_time: document.getElementById('reminderTime').value || null
        };

        await api('/api/tasks', 'POST', data);

        showMessage('Task added successfully! ♡');

        document.getElementById('taskTitle').value = '';
        document.getElementById('taskDescription').value = '';
        document.getElementById('dueDate').value = '';
        document.getElementById('reminderTime').value = '';

        await loadTasks();
        await loadReminders();

    } catch (error) {
        showMessage(error.message);
    }
}

async function loadTasks() {
    allTasks = await api('/api/tasks');

    const total = allTasks.length;
    const completed = allTasks.filter(t => t.status === 'Completed').length;

    document.getElementById('total').textContent = total;
    document.getElementById('completed').textContent = completed;
    document.getElementById('pending').textContent = total - completed;

    displayTasks();
}

function displayTasks() {
    const container = document.getElementById('tasks');
    const search = document.getElementById('search').value.toLowerCase();
    const filter = document.getElementById('filter').value;

    container.innerHTML = '';

    const filtered = allTasks.filter(task =>
        task.title.toLowerCase().includes(search) &&
        (filter === 'All' || task.status === filter)
    );

    if (!filtered.length) {
        container.textContent = 'No tasks found. Add a new task! ♡';
        return;
    }

    filtered.forEach(task => {
        const card = document.createElement('div');
        card.className = 'task-card';

        if (task.status === 'Completed') {
            card.classList.add('completed-task');
        }

        const title = document.createElement('h3');
        title.textContent = task.title;

        const description = document.createElement('p');
        description.textContent = task.description || '';

        const details = document.createElement('p');
        details.textContent =
            `${task.priority} Priority | ${task.status}` +
            (task.due_date ? ` | Due: ${new Date(task.due_date).toLocaleString()}` : '');

        card.append(title, description, details);

        const completeButton = document.createElement('button');
        completeButton.textContent =
            task.status === 'Completed' ? 'Reopen' : 'Complete';

        completeButton.onclick = () => updateTask(task);

        const editButton = document.createElement('button');
        editButton.textContent = 'Edit';
        editButton.onclick = () => editTask(task);

        const deleteButton = document.createElement('button');
        deleteButton.textContent = 'Delete';
        deleteButton.onclick = () => deleteTask(task.task_id);

        card.append(completeButton, editButton, deleteButton);
        container.appendChild(card);
    });
}

async function updateTask(task, changes = {}) {
    try {
        await api('/api/tasks/' + task.task_id, 'PUT', {
            title: task.title,
            description: task.description,
            priority: task.priority,
            due_date: task.due_date,
            status: changes.status || (
                task.status === 'Completed' ? 'Pending' : 'Completed'
            )
        });

        await loadTasks();

    } catch (error) {
        showMessage(error.message);
    }
}

async function editTask(task) {
    const title = prompt('Enter new task title:', task.title);

    if (title === null || !title.trim()) return;

    const description = prompt('Enter description:', task.description || '');

    if (description === null) return;

    const priority = prompt('Enter priority: Low, Medium or High', task.priority);

    if (!['Low', 'Medium', 'High'].includes(priority)) {
        showMessage('Please enter Low, Medium or High.');
        return;
    }

    try {
        await api('/api/tasks/' + task.task_id, 'PUT', {
            title,
            description,
            priority,
            due_date: task.due_date,
            status: task.status
        });

        await loadTasks();

    } catch (error) {
        showMessage(error.message);
    }
}

async function deleteTask(id) {
    if (!confirm('Are you sure you want to delete this task?')) return;

    try {
        await api('/api/tasks/' + id, 'DELETE');
        await loadTasks();
        await loadReminders();

    } catch (error) {
        showMessage(error.message);
    }
}

async function loadReminders() {
    const reminders = await api('/api/reminders');
    const container = document.getElementById('reminderList');

    container.innerHTML = '';

    if (!reminders.length) {
        container.textContent = 'No reminders scheduled.';
        return;
    }

    reminders.forEach(reminder => {
        const item = document.createElement('p');

        item.textContent =
            `${reminder.title} — ${new Date(reminder.reminder_time).toLocaleString()} (${reminder.reminder_status})`;

        container.appendChild(item);
    });
}

async function enableNotifications() {
    if (!('Notification' in window)) {
        showMessage('Browser notifications are not supported.');
        return;
    }

    const permission = await Notification.requestPermission();

    if (permission === 'granted') {
        showMessage('Browser notifications enabled! ♡');
    } else {
        showMessage('Notification permission was not granted.');
    }
}

async function checkReminders() {
    if (!('Notification' in window) ||
        Notification.permission !== 'granted') return;

    try {
        const reminders = await api('/api/reminders');
        const now = Date.now();

        reminders.forEach(reminder => {
            const id = reminder.reminder_id;
            const time = new Date(reminder.reminder_time).getTime();

            if (
                reminder.reminder_status === 'Pending' &&
                time <= now &&
                !notifiedReminders.has(id)
            ) {
                new Notification('Taskify Reminder ♡', {
                    body: 'Time to work on: ' + reminder.title
                });

                notifiedReminders.add(id);
            }
        });

    } catch (error) {
        console.error(error);
    }
}

// INITIALISE
async function init() {
    try {
        await loadDashboard();
    } catch (error) {
        console.error(error);
    }

    setInterval(checkReminders, 30000);
}

init();