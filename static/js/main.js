// ==========================================
// AUTOMATIC STORAGE FILE INTERCEPTOR
// ==========================================
const originalSetItem = localStorage.setItem;
localStorage.setItem = function(key, value) {
    originalSetItem.apply(this, arguments);
    if (key.startsWith('sh.')) {
        if (window.pywebview && window.pywebview.api) {
            const keys = ['sh.profile', 'sh.tasks', 'sh.events', 'sh.notes', 'sh.timetable', 'sh.gpa', 'sh.accent', 'sh.mode'];
            const bundle = {};
            keys.forEach(k => bundle[k] = localStorage.getItem(k));
            window.pywebview.api.save_data(JSON.stringify(bundle));
        }

        // Force refresh Global UI elements if core data changes
        if (['sh.tasks', 'sh.events', 'sh.timetable', 'sh.gpa', 'sh.profile'].includes(key)) {
            setTimeout(() => {
                if(typeof refreshNotifications === 'function') refreshNotifications();
                if(typeof initDashboard === 'function') initDashboard();
            }, 100);
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    const sidebarLinks = document.querySelectorAll('.sidebar-link');
    const views = document.querySelectorAll('.app-view');

    sidebarLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            sidebarLinks.forEach(l => l.classList.remove('active', 'text-blue-400'));
            e.currentTarget.classList.add('active');
            const targetViewId = e.currentTarget.getAttribute('data-target');

            views.forEach(view => {
                view.classList.add('hidden');
                if (view.id === targetViewId) {
                    view.classList.remove('hidden');
                }
            });
        });
    });

    if (window.pywebview && window.pywebview.api) {
        restoreFromDisk();
    } else {
        window.addEventListener('pywebviewready', restoreFromDisk);
    }
});

async function restoreFromDisk() {
    try {
        const fileContent = await window.pywebview.api.load_data();
        const diskData = JSON.parse(fileContent);
        if (diskData) {
            for (const key in diskData) {
                if (diskData[key]) originalSetItem.call(localStorage, key, diskData[key]);
            }
        }
    } catch(e) { console.error("Data restoration failed:", e); }

    initSettings();
    initTasksAndEvents();
    initTimetable();
    initNotes();
    initQRTools();
    initCalculators();
    initNotifications();
    initDashboard(); // NEW: Initialize Dashboard!
}

// ==========================================
// REAL-TIME DASHBOARD LOGIC
// ==========================================
function initDashboard() {
    const view = document.getElementById('view-dashboard');
    if (!view) return;

    const today = new Date();
    const options = { weekday: 'long', month: 'long', day: 'numeric' };

    // Set Header Date
    const dateEl = document.getElementById('dash-date-main');
    if(dateEl) dateEl.textContent = today.toLocaleDateString(undefined, options) + " · Here's your snapshot for today.";

    // 1. Pull Profile
    const profile = JSON.parse(localStorage.getItem('sh.profile')) || {};
    const greetingEl = document.getElementById('dash-greeting-main');
    if (greetingEl) {
        const firstName = profile.name ? profile.name.split(' ')[0] : 'Student';
        greetingEl.innerHTML = `Good day, ${firstName} <span class="animate-wave inline-block origin-bottom-right">👋</span>`;
    }

    // 2. Pull Tasks & Events
    const tasks = JSON.parse(localStorage.getItem('sh.tasks')) || [];
    const openTasks = tasks.filter(t => !t.done);
    const events = JSON.parse(localStorage.getItem('sh.events')) || [];

    document.getElementById('dash-metric-tasks').textContent = openTasks.length;
    document.getElementById('dash-metric-events').textContent = events.length;

    // Render Mini Tasks List
    const taskList = document.getElementById('dash-mini-tasks');
    if (taskList) {
        taskList.innerHTML = '';
        // Sort tasks: High > Medium > Low
        const sortedTasks = [...openTasks].sort((a,b) => {
            const p = { 'high': 3, 'medium': 2, 'low': 1 };
            return (p[b.priority] || 0) - (p[a.priority] || 0);
        });

        if (sortedTasks.length === 0) {
            taskList.innerHTML = `<div class="p-4 text-center text-xs text-gray-500 border border-dashed rounded-xl" style="border-color: var(--border-soft);">All caught up!</div>`;
        } else {
            // Show top 5 tasks
            sortedTasks.slice(0, 5).forEach(t => {
                let pColor = t.priority === 'high' ? "bg-red-500" : (t.priority === 'medium' ? "bg-yellow-500" : "bg-gray-500");
                taskList.insertAdjacentHTML('beforeend', `
                    <div class="flex items-center gap-3 p-2 rounded-lg bg-black/20" style="border: 1px solid var(--border-soft);">
                        <div class="w-2 h-2 rounded-full ${pColor}"></div>
                        <div class="text-xs font-bold truncate flex-1" style="color: var(--text-main);">${t.title}</div>
                    </div>
                `);
            });
        }
    }

    // 3. Pull Timetable for Today
    const timetable = JSON.parse(localStorage.getItem('sh.timetable')) || [];
    const todayMap = {1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat", 0: "Sun"};
    const todayStr = todayMap[today.getDay()];
    const todaysClasses = timetable.filter(c => c.day === todayStr).sort((a, b) => a.start.localeCompare(b.start));

    document.getElementById('dash-metric-classes').textContent = todaysClasses.length;

    const classList = document.getElementById('dash-mini-timetable');
    if (classList) {
        classList.innerHTML = '';
        if (todaysClasses.length === 0) {
            classList.innerHTML = `<div class="p-8 flex flex-col items-center justify-center text-center text-xs text-gray-500 border border-dashed rounded-2xl h-full" style="border-color: var(--border-soft);"><span class="text-2xl mb-2">🌴</span> You have a free day today! Enjoy your rest.</div>`;
        } else {
            todaysClasses.forEach(c => {
                classList.insertAdjacentHTML('beforeend', `
                    <div class="flex items-start gap-4 p-3 rounded-xl relative overflow-hidden" style="background: rgba(0,0,0,0.15); border: 1px solid var(--border-soft);">
                        <div class="absolute left-0 top-0 w-1 h-full ${c.color}"></div>
                        <div class="text-[10px] font-black w-12 shrink-0 pt-0.5" style="color: var(--accent);">${formatAMPM(c.start)}</div>
                        <div>
                            <div class="text-sm font-bold leading-tight mb-1" style="color: var(--text-main);">${c.subject}</div>
                            <div class="text-[10px] uppercase font-bold text-gray-400">${c.type} ${c.room ? '• ' + c.room : ''}</div>
                        </div>
                    </div>
                `);
            });
        }
    }

    // 4. Pull GPA
    const courses = JSON.parse(localStorage.getItem('sh.gpa')) || [];
    let totalC = 0, totalP = 0;
    courses.forEach(c => { totalC += c.credits; totalP += (c.credits * c.grade); });
    const gpa = totalC > 0 ? (totalP / totalC) : 0;
    document.getElementById('dash-metric-gpa').textContent = gpa.toFixed(2);

    // 5. Setup Quick Jot Logic
    const jotBtn = document.getElementById('dash-jot-btn');
    if (jotBtn) {
        // Remove old listeners to prevent multiple fires
        const newBtn = jotBtn.cloneNode(true);
        jotBtn.parentNode.replaceChild(newBtn, jotBtn);

        newBtn.addEventListener('click', () => {
            const titleInput = document.getElementById('dash-jot-title');
            const bodyInput = document.getElementById('dash-jot-body');

            if (!bodyInput.value.trim()) return;

            let notes = JSON.parse(localStorage.getItem('sh.notes')) || [];
            const newNote = {
                id: Date.now().toString(),
                title: titleInput.value.trim() || "Quick Jot",
                body: bodyInput.value.replace(/\n/g, "<br>"),
                isPinned: false,
                updatedAt: new Date().getTime()
            };

            notes.unshift(newNote);
            localStorage.setItem('sh.notes', JSON.stringify(notes)); // This triggers the interceptor auto-save!

            // Re-render notes view if it's already active
            if(typeof initNotes === 'function') initNotes();

            // Visual feedback
            titleInput.value = '';
            bodyInput.value = '';
            const originalText = newBtn.textContent;
            newBtn.textContent = "Saved to Notes!";
            newBtn.style.background = "#22c55e"; // green
            setTimeout(() => {
                newBtn.textContent = originalText;
                newBtn.style.background = "var(--accent)";
            }, 2000);
        });
    }

    // Helper for 24h to 12h formatting
    function formatAMPM(timeStr) {
        if (!timeStr) return '';
        let [hours, minutes] = timeStr.split(':');
        hours = parseInt(hours, 10);
        let ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12;
        hours = hours ? hours : 12;
        return `${hours}:${minutes} ${ampm}`;
    }
}


// ==========================================
// SMART NOTIFICATION CENTER LOGIC
// ==========================================
function initNotifications() {
    const btn = document.getElementById('notification-btn');
    const panel = document.getElementById('notification-panel');

    // Toggle Panel
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        panel.classList.toggle('hidden');
    });

    // Close panel if clicked outside
    document.addEventListener('click', (e) => {
        if (!panel.contains(e.target) && e.target !== btn) {
            panel.classList.add('hidden');
        }
    });

    refreshNotifications();
}

function refreshNotifications() {
    const list = document.getElementById('notification-list');
    const dot = document.getElementById('notification-dot');
    const countLabel = document.getElementById('notification-count');

    if (!list || !dot || !countLabel) return;

    let alerts = [];
    const today = new Date();

    // 1. Scan for High Priority Tasks
    const tasks = JSON.parse(localStorage.getItem('sh.tasks')) || [];
    const openHighPriority = tasks.filter(t => !t.done && t.priority === 'high');
    openHighPriority.forEach(t => {
        alerts.push({
            type: 'Task',
            color: 'text-red-500',
            bg: 'bg-red-500/10',
            icon: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`,
            text: `High Priority: ${t.title}`
        });
    });

    // 2. Scan for Events Today
    const events = JSON.parse(localStorage.getItem('sh.events')) || [];
    const todayYYYYMMDD = today.toISOString().split('T')[0];
    const todaysEvents = events.filter(e => e.date === todayYYYYMMDD);
    todaysEvents.forEach(e => {
        alerts.push({
            type: 'Event',
            color: 'text-yellow-500',
            bg: 'bg-yellow-500/10',
            icon: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>`,
            text: `${e.type}: ${e.title}`
        });
    });

    // 3. Scan for Timetable Classes Today
    const timetable = JSON.parse(localStorage.getItem('sh.timetable')) || [];
    const todayMap = {1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat", 0: "Sun"};
    const todayStr = todayMap[today.getDay()];
    const todaysClasses = timetable.filter(c => c.day === todayStr);
    if (todaysClasses.length > 0) {
        alerts.push({
            type: 'Schedule',
            color: 'text-blue-500',
            bg: 'bg-blue-500/10',
            icon: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`,
            text: `You have ${todaysClasses.length} activity block(s) scheduled today.`
        });
    }

    // Render Logic
    list.innerHTML = '';
    countLabel.textContent = alerts.length;

    if (alerts.length === 0) {
        dot.classList.add('hidden');
        list.innerHTML = `<div class="p-4 text-center text-xs text-gray-500">All caught up! No active alerts.</div>`;
    } else {
        dot.classList.remove('hidden');
        alerts.forEach(a => {
            list.insertAdjacentHTML('beforeend', `
                <div class="flex items-start gap-3 p-2.5 rounded-xl transition-colors hover:bg-white/5 cursor-pointer">
                    <div class="p-1.5 rounded-lg shrink-0 ${a.bg} ${a.color}">${a.icon}</div>
                    <div>
                        <div class="text-[11px] font-bold" style="color: var(--text-main);">${a.type}</div>
                        <div class="text-[10px] leading-tight mt-0.5" style="color: var(--text-muted);">${a.text}</div>
                    </div>
                </div>
            `);
        });
    }
}

// ==========================================
// SETTINGS & PROFILE LOGIC
// ==========================================
function initSettings() {
    const savedColor = localStorage.getItem('sh.accent') || '#38BDF8';
    const savedMode = localStorage.getItem('sh.mode') || 'dark';
    window.changeTheme(savedColor); window.setAppearance(savedMode);

    const pName = document.getElementById('profile-name');
    const pDob = document.getElementById('profile-dob');
    const pCourse = document.getElementById('profile-course');
    const pSchool = document.getElementById('profile-school');
    const saveBtn = document.getElementById('save-profile-btn');

    let profile = JSON.parse(localStorage.getItem('sh.profile')) || {
        name: "Aditya Kumar", dob: "2000-07-09", course: "BCA (2023-2026)", school: "Institute of Technology & Science"
    };

    function renderProfile() {
        if(pName) pName.value = profile.name || '';
        if(pDob) pDob.value = profile.dob || '';
        if(pCourse) pCourse.value = profile.course || '';
        if(pSchool) pSchool.value = profile.school || '';

        const sidebarName = document.getElementById('sidebar-user-name');
        const dashGreeting = document.getElementById('dashboard-greeting');
        const sidebarInitials = document.getElementById('sidebar-user-initials');

        if(sidebarName) sidebarName.textContent = profile.name || "Student";
        if(sidebarInitials && profile.name) {
            let parts = profile.name.split(' ');
            sidebarInitials.textContent = parts.length > 1 ? parts[0][0].toUpperCase() + parts[1][0].toUpperCase() : parts[0][0].toUpperCase();
        }
    }

    if(saveBtn) {
        saveBtn.addEventListener('click', () => {
            profile = { name: pName.value.trim(), dob: pDob.value, course: pCourse.value.trim(), school: pSchool.value.trim() };
            localStorage.setItem('sh.profile', JSON.stringify(profile));
            renderProfile();
            const originalText = saveBtn.textContent; saveBtn.textContent = "Saved to App!";
            setTimeout(() => saveBtn.textContent = originalText, 2000);
        });
    }
    renderProfile();
}

window.changeTheme = function(hexColor) {
    document.documentElement.style.setProperty('--accent', hexColor);
    localStorage.setItem('sh.accent', hexColor);
    let c = hexColor.substring(1).split('');
    if(c.length == 3) c = [c[0], c[0], c[1], c[1], c[2], c[2]];
    c = '0x' + c.join('');
    document.documentElement.style.setProperty('--accent-soft', `rgba(${(c>>16)&255},${(c>>8)&255},${c&255},0.15)`);

    const buttons = document.querySelectorAll('.theme-btn');
    buttons.forEach(btn => {
        btn.style.borderColor = 'var(--border-soft)'; btn.style.boxShadow = 'none';
        let check = btn.querySelector('.theme-check'); if(check) check.remove();
        if (btn.getAttribute('onclick').includes(hexColor)) {
            btn.style.borderColor = 'var(--accent)'; btn.style.boxShadow = '0 0 15px var(--accent-soft)';
            btn.insertAdjacentHTML('beforeend', `<svg class="theme-check h-4 w-4 shrink-0" style="color: var(--accent);" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>`);
        }
    });
};

window.setAppearance = function(mode) {
    localStorage.setItem('sh.mode', mode);
    const body = document.body;
    const btnLight = document.getElementById('btn-mode-light');
    const btnDark = document.getElementById('btn-mode-dark');

    if (btnLight) { btnLight.style.borderColor = 'var(--border-soft)'; btnLight.style.boxShadow = 'none'; }
    if (btnDark) { btnDark.style.borderColor = 'var(--border-soft)'; btnDark.style.boxShadow = 'none'; }

    if (mode === 'light') {
        body.classList.add('light-mode');
        if (btnLight) { btnLight.style.borderColor = 'var(--accent)'; btnLight.style.boxShadow = '0 0 15px var(--accent-soft)'; }
    } else {
        body.classList.remove('light-mode');
        if (btnDark) { btnDark.style.borderColor = 'var(--accent)'; btnDark.style.boxShadow = '0 0 15px var(--accent-soft)'; }
    }
};

// ==========================================
// TASKS & EVENTS LOGIC
// ==========================================
function initTasksAndEvents() {
    const view = document.getElementById('view-tasks');
    if (!view) return;

    const tTitle = document.getElementById('new-task-title');
    const tPriority = document.getElementById('new-task-priority');
    const tAdd = document.getElementById('add-task-btn');
    const openList = document.getElementById('open-tasks-list');
    let tasks = JSON.parse(localStorage.getItem('sh.tasks')) || [];

    const eTitle = document.getElementById('new-event-title');
    const eType = document.getElementById('new-event-type');
    const eDate = document.getElementById('new-event-date');
    const eAdd = document.getElementById('add-event-btn');
    const eList = document.getElementById('events-list');
    let events = JSON.parse(localStorage.getItem('sh.events')) || [];

    function renderTasks() {
        localStorage.setItem('sh.tasks', JSON.stringify(tasks));
        openList.innerHTML = '';
        const openTasks = tasks.filter(t => !t.done);

        openTasks.forEach(t => {
            let pColor = t.priority === 'high' ? "bg-red-900/30 text-red-500" : (t.priority === 'medium' ? "bg-yellow-900/30 text-yellow-500" : "bg-gray-800/30 text-gray-500");
            openList.insertAdjacentHTML('beforeend', `
                <li class="flex items-center justify-between gap-3 py-3 border-t" style="border-color: var(--border-soft);">
                    <div class="flex items-center gap-3 min-w-0 flex-1 cursor-pointer" onclick="toggleTask('${t.id}')">
                        <input type="checkbox" class="w-4 h-4 rounded cursor-pointer pointer-events-none" style="border: 1px solid var(--border-strong);">
                        <div class="truncate text-sm font-medium transition-all" style="color: var(--text-main);">${t.title}</div>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <span class="text-[10px] uppercase tracking-wider font-semibold px-2 py-1 rounded-full ${pColor}">${t.priority}</span>
                        <button onclick="deleteTask('${t.id}')" class="text-gray-500 hover:text-red-500 font-bold transition-colors">✕</button>
                    </div>
                </li>`);
        });

        document.getElementById('open-task-count').textContent = openTasks.length;
        document.getElementById('open-tasks-empty').style.display = openTasks.length === 0 ? 'block' : 'none';
    }

    function renderEvents() {
        localStorage.setItem('sh.events', JSON.stringify(events));
        eList.innerHTML = '';
        events.sort((a,b) => new Date(a.date) - new Date(b.date));

        events.forEach(ev => {
            eList.insertAdjacentHTML('beforeend', `
                <li class="flex items-center justify-between gap-3 py-3 border-t" style="border-color: var(--border-soft);">
                    <div class="flex-1 min-w-0">
                        <div class="truncate text-sm font-medium" style="color: var(--text-main);">${ev.title}</div>
                        <div class="text-xs mt-1" style="color: var(--text-muted)">${ev.type} • ${ev.date}</div>
                    </div>
                    <button onclick="deleteEvent('${ev.id}')" class="text-gray-500 hover:text-red-500 font-bold transition-colors">✕</button>
                </li>`);
        });

        document.getElementById('event-count').textContent = events.length;
        document.getElementById('events-empty').style.display = events.length === 0 ? 'block' : 'none';
    }

    window.toggleTask = (id) => {
        const t = tasks.find(x => x.id === id);
        if(t) t.done = !t.done;
        renderTasks();
    };
    window.deleteTask = (id) => { tasks = tasks.filter(t => t.id !== id); renderTasks(); };
    window.deleteEvent = (id) => { events = events.filter(e => e.id !== id); renderEvents(); };

    tAdd.addEventListener('click', () => {
        if (!tTitle.value.trim()) return;
        tasks.unshift({ id: Date.now().toString(), title: tTitle.value.trim(), priority: tPriority.value, done: false });
        tTitle.value = ''; renderTasks();
    });

    eAdd.addEventListener('click', () => {
        if (!eTitle.value.trim() || !eDate.value) { alert("Add title and date"); return; }
        events.push({ id: Date.now().toString(), title: eTitle.value.trim(), type: eType.value, date: eDate.value });
        eTitle.value = ''; eDate.value = ''; renderEvents();
    });

    renderTasks(); renderEvents();
}

// ==========================================
// ADVANCED NOTES LOGIC
// ==========================================
function initNotes() {
    const view = document.getElementById('view-notes');
    if (!view) return;

    let notes = JSON.parse(localStorage.getItem('sh.notes')) || [];
    let activeId = null;

    const listEl = document.getElementById('note-list');
    const searchInput = document.getElementById('note-search');
    const addBtn = document.getElementById('add-note-btn');
    const editorEmpty = document.getElementById('note-editor-empty');
    const editorActive = document.getElementById('note-editor-active');
    const titleInput = document.getElementById('note-title-input');
    const bodyInput = document.getElementById('note-body-input');

    const wordCount = document.getElementById('note-word-count');
    const pinBtn = document.getElementById('note-pin-btn');
    const deleteBtn = document.getElementById('note-delete-btn');
    const exportBtn = document.getElementById('note-export-btn');
    const explicitSaveBtn = document.getElementById('explicit-save-btn');
    const saveStatusSpan = document.getElementById('note-saved-status');

    window.formatNote = (command) => { document.execCommand(command, false, null); bodyInput.focus(); updateActiveNote(); };

    function getCounts(htmlStr) {
        let text = htmlStr.replace(/<[^>]*>?/gm, ' ').trim();
        const w = text ? text.split(/\s+/).length : 0;
        return `${w} words`;
    }

    function renderNotes() {
        // We pull from storage FIRST to ensure we grab any notes added via Quick Jot
        notes = JSON.parse(localStorage.getItem('sh.notes')) || [];

        const q = searchInput.value.toLowerCase();
        listEl.innerHTML = '';

        let filtered = notes.filter(n => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q));
        filtered.sort((a, b) => { if (a.isPinned === b.isPinned) return b.updatedAt - a.updatedAt; return a.isPinned ? -1 : 1; });

        if(filtered.length === 0) listEl.innerHTML = `<div class="p-6 text-center text-xs border border-dashed rounded-xl mt-4" style="border-color: var(--border-soft); color: var(--text-muted)">No notes found.</div>`;

        filtered.forEach(n => {
            const isActive = n.id === activeId;
            const bgClass = isActive ? 'background: var(--accent-soft); border-color: var(--accent);' : 'border-color: transparent;';
            const pinIcon = n.isPinned ? `<svg class="w-3.5 h-3.5 text-yellow-500" fill="currentColor" viewBox="0 0 20 20"><path d="M5 4a2 2 0 012-2h6a2 2 0 012 2v14l-5-2.5L5 18V4z"/></svg>` : '';
            let cleanPreview = n.body.replace(/<[^>]*>?/gm, ' ');

            listEl.insertAdjacentHTML('beforeend', `
                <li onclick="selectNote('${n.id}')" class="group flex flex-col w-full gap-1 rounded-xl p-3 cursor-pointer transition-all border" style="${bgClass} ${!isActive && 'hover:border-[var(--border-strong)] bg-black/20'}">
                    <div class="flex items-center justify-between w-full"><div class="truncate font-semibold text-sm" style="color: ${isActive ? 'var(--accent)' : 'var(--text-main)'}">${n.title || "Untitled Note"}</div>${pinIcon}</div>
                    <div class="truncate text-xs" style="color: var(--text-muted)">${cleanPreview.slice(0, 45) || "Empty..."}</div>
                </li>`);
        });

        if (activeId) {
            const activeNote = notes.find(n => n.id === activeId);
            editorEmpty.classList.add('hidden'); editorActive.classList.remove('hidden');

            if(document.activeElement !== titleInput) titleInput.value = activeNote.title;
            if(document.activeElement !== bodyInput) bodyInput.innerHTML = activeNote.body;

            wordCount.textContent = getCounts(activeNote.body);

            if(activeNote.isPinned) { pinBtn.classList.add('text-yellow-500'); pinBtn.classList.remove('text-gray-400'); pinBtn.innerHTML = `<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path d="M5 4a2 2 0 012-2h6a2 2 0 012 2v14l-5-2.5L5 18V4z"/></svg>`; }
            else { pinBtn.classList.remove('text-yellow-500'); pinBtn.classList.add('text-gray-400'); pinBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"/></svg>`; }

        } else { editorEmpty.classList.remove('hidden'); editorActive.classList.add('hidden'); }
    }

    window.selectNote = (id) => { activeId = id; renderNotes(); };
    deleteBtn.addEventListener('click', () => {
        if(!activeId) return;
        if(confirm("Delete this note?")) { notes = notes.filter(n => n.id !== activeId); localStorage.setItem('sh.notes', JSON.stringify(notes)); activeId = null; renderNotes(); }
    });

    pinBtn.addEventListener('click', () => {
        if(!activeId) return; const note = notes.find(n => n.id === activeId); note.isPinned = !note.isPinned; localStorage.setItem('sh.notes', JSON.stringify(notes)); renderNotes();
    });

    exportBtn.addEventListener('click', () => {
        if(!activeId) return;
        const note = notes.find(n => n.id === activeId);
        const cleanText = note.body.replace(/<br>/g, '\n').replace(/<[^>]*>?/gm, '');
        const blob = new Blob([cleanText], { type: "text/plain;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = (note.title || "StudentHub_Note") + ".txt";
        a.click();
    });

    addBtn.addEventListener('click', () => {
        const newNote = { id: Date.now().toString(), title: "", body: "", isPinned: false, updatedAt: new Date().getTime() };
        notes.unshift(newNote); localStorage.setItem('sh.notes', JSON.stringify(notes)); activeId = newNote.id; renderNotes(); titleInput.focus();
    });

    if(explicitSaveBtn) {
        explicitSaveBtn.addEventListener('click', () => {
            if(!activeId) return;
            updateActiveNote();
            saveStatusSpan.textContent = "Saved to App!"; saveStatusSpan.classList.remove('hidden');
            setTimeout(() => { saveStatusSpan.classList.add('hidden'); }, 2000);
        });
    }

    searchInput.addEventListener('input', renderNotes);

    const updateActiveNote = () => {
        if(!activeId) return; const note = notes.find(n => n.id === activeId);
        note.title = titleInput.value; note.body = bodyInput.innerHTML; note.updatedAt = new Date().getTime();
        localStorage.setItem('sh.notes', JSON.stringify(notes));
        renderNotes();
    };

    titleInput.addEventListener('input', () => updateActiveNote());
    bodyInput.addEventListener('input', () => updateActiveNote());
    renderNotes();
}

// ==========================================
// PERSONAL TIME SYSTEM (Timetable with AM/PM)
// ==========================================
function initTimetable() {
    const view = document.getElementById('view-timetable');
    if(!view) return;

    const ticker = document.getElementById('timetable-today-ticker');
    const todayMap = {1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat", 0: "Sun"};
    const d = new Date();
    const todayStr = todayMap[d.getDay()];
    if(ticker) ticker.textContent = `Today is ${d.toLocaleDateString('en-US', {weekday: 'long'})}`;

    const daySelect = document.getElementById('tt-day');
    const subInput = document.getElementById('tt-subject');
    const typeSelect = document.getElementById('tt-type');
    const startInput = document.getElementById('tt-start');
    const endInput = document.getElementById('tt-end');
    const roomInput = document.getElementById('tt-room');
    const addBtn = document.getElementById('tt-add-btn');
    const grid = document.getElementById('timetable-grid');

    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const colors = ["bg-red-500", "bg-blue-500", "bg-green-500", "bg-purple-500", "bg-orange-500", "bg-pink-500", "bg-indigo-500"];
    let classes = JSON.parse(localStorage.getItem('sh.timetable')) || [];

    function formatAMPM(timeStr) {
        if (!timeStr) return '';
        let [hours, minutes] = timeStr.split(':');
        hours = parseInt(hours, 10);
        let ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12;
        hours = hours ? hours : 12;
        return `${hours}:${minutes} ${ampm}`;
    }

    function renderTimetable() {
        localStorage.setItem('sh.timetable', JSON.stringify(classes));
        grid.innerHTML = '';

        days.forEach(dayName => {
            const dayClasses = classes.filter(c => c.day === dayName).sort((a, b) => a.start.localeCompare(b.start));

            const isToday = dayName === todayStr;
            const borderClass = isToday ? 'border-[var(--accent)] shadow-[0_0_15px_var(--accent-soft)]' : 'border-transparent shadow-none';
            const textHighlight = isToday ? 'color: var(--accent);' : 'color: var(--text-main);';

            let html = `
            <div class="card-float p-4 min-h-[300px] flex flex-col transition-all duration-300 ${borderClass}" style="background: var(--bg-card);">
                <div class="mb-4 flex items-center justify-between pb-2 border-b border-[var(--border-soft)] shrink-0">
                    <div class="text-sm font-black uppercase tracking-wider" style="${textHighlight}">${dayName}</div>
                    <div class="text-xs font-bold rounded-md px-2 py-0.5" style="background: var(--border-soft); color: var(--text-muted);">${dayClasses.length}</div>
                </div>
                <div class="space-y-3 flex-1 overflow-y-auto pr-1">`;

            if (dayClasses.length === 0) {
                html += `
                <div class="rounded-xl border border-dashed flex items-center justify-center h-24 text-xs font-medium" style="border-color: var(--border-soft); color: var(--text-muted);">
                    Free Day
                </div>`;
            } else {
                dayClasses.forEach(c => {
                    let badgeBg = "bg-white/10 text-white";
                    if(c.type === "Study") badgeBg = "bg-blue-500/20 text-blue-400";
                    if(c.type === "Lecture") badgeBg = "bg-green-500/20 text-green-400";
                    if(c.type === "Personal") badgeBg = "bg-purple-500/20 text-purple-400";
                    if(c.type === "Work") badgeBg = "bg-orange-500/20 text-orange-400";

                    html += `
                    <div class="group relative overflow-hidden rounded-xl border transition-all hover:-translate-y-1 p-3.5" style="border-color: var(--border-soft); background: rgba(0,0,0,0.15);">
                        <div class="absolute left-0 top-0 h-full w-1 ${c.color}"></div>
                        <div class="pl-2 pr-1">
                            <div class="flex items-start justify-between mb-2 gap-3">
                                <div class="text-sm font-bold leading-tight flex-1 break-words" style="color: var(--text-main);">${c.subject}</div>
                                <div class="text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded shrink-0 ${badgeBg}">${c.type || 'Block'}</div>
                            </div>
                            <div class="text-[11px] font-bold flex items-center gap-1.5 mb-2" style="color: var(--text-main);">
                                <svg class="w-3.5 h-3.5 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg> 
                                <span>${formatAMPM(c.start)} - ${formatAMPM(c.end)}</span>
                            </div>
                            ${c.room ? `
                            <div class="text-[11px] font-medium flex items-center gap-1.5 mb-1" style="color: var(--text-muted);">
                                <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                                <span class="break-words">${c.room}</span>
                            </div>` : ''}
                        </div>
                        <button onclick="deleteClass('${c.id}')" class="absolute right-1 bottom-1 hidden rounded p-1.5 text-gray-500 hover:text-red-500 hover:bg-red-500/10 group-hover:block transition-colors">
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        </button>
                    </div>`;
                });
            }
            html += `</div></div>`;
            grid.insertAdjacentHTML('beforeend', html);
        });
    }

    window.deleteClass = (id) => { classes = classes.filter(c => c.id !== id); renderTimetable(); };

    if(addBtn) {
        addBtn.addEventListener('click', () => {
            if(!subInput.value.trim() || !startInput.value || !endInput.value) { alert("Enter a subject and times."); return; }
            classes.push({
                id: Date.now().toString(),
                day: daySelect.value,
                subject: subInput.value.trim(),
                type: typeSelect.value,
                start: startInput.value,
                end: endInput.value,
                room: roomInput.value.trim(),
                color: colors[Math.floor(Math.random() * colors.length)]
            });
            subInput.value = ''; roomInput.value = '';
            renderTimetable();
        });
    }
    renderTimetable();
}

// ==========================================
// CALCULATORS & QR TOOLS
// ==========================================
function initCalculators() {
    const view = document.getElementById('view-calculators');
    if(!view) return;

    const listContainer = document.getElementById('gpa-courses-list');
    const gpaDisplay = document.getElementById('gpa-result-display');
    const coursesCountDisplay = document.getElementById('gpa-courses-count');
    const percentageDisplay = document.getElementById('gpa-percentage-display');

    let courses = JSON.parse(localStorage.getItem('sh.gpa')) || [];

    function renderGPA() {
        localStorage.setItem('sh.gpa', JSON.stringify(courses));
        let html = ''; let totalC = 0, totalP = 0;

        if (courses.length === 0) html = `<div class="text-center py-6 text-xs text-gray-500 border border-dashed rounded-xl" style="border-color: var(--border-soft);">No courses added.</div>`;

        courses.forEach(c => {
            totalC += c.credits; totalP += (c.credits * c.grade);
            html += `
            <div class="grid grid-cols-[1fr_80px_80px_40px] gap-3 items-center bg-black/20 p-2 rounded-xl border transition-colors hover:border-gray-600" style="border-color: var(--border-soft);">
                <input type="text" value="${c.name}" placeholder="Course Name" class="w-full p-2 text-sm bg-transparent border-none outline-none font-medium" style="color: var(--text-main);" onchange="updateCourse('${c.id}', 'name', this.value)">
                <input type="number" min="0" value="${c.credits}" class="w-full p-2 text-center text-sm bg-black/30 rounded-lg border-none outline-none" style="color: var(--text-main);" onchange="updateCourse('${c.id}', 'credits', Number(this.value))">
                <input type="number" min="0" max="10" value="${c.grade}" class="w-full p-2 text-center text-sm bg-black/30 rounded-lg border-none outline-none font-bold" style="color: var(--accent);" onchange="updateCourse('${c.id}', 'grade', Number(this.value))">
                <button class="flex items-center justify-center h-8 w-8 rounded-lg text-gray-500 hover:text-red-500 hover:bg-red-500/10 transition-colors" onclick="deleteCourse('${c.id}')"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
            </div>`;
        });

        if (listContainer) listContainer.innerHTML = html;
        const gpa = totalC > 0 ? (totalP / totalC) : 0;
        if (gpaDisplay) gpaDisplay.textContent = gpa.toFixed(2);
        if (coursesCountDisplay) coursesCountDisplay.textContent = `across ${courses.length} course(s)`;
        if (percentageDisplay) percentageDisplay.textContent = `${(gpa * 9.5).toFixed(1)}%`;
    }

    window.updateCourse = (id, field, value) => { const c = courses.find(x => x.id === id); if(c) { c[field] = value; renderGPA(); } };
    window.deleteCourse = (id) => { courses = courses.filter(x => x.id !== id); renderGPA(); };
    window.addCourse = () => { courses.push({ id: Date.now().toString(), name: "", credits: 3, grade: 8 }); renderGPA(); };
    window.clearGPA = () => { if(confirm("Clear all courses?")) { courses = []; renderGPA(); } };

    renderGPA();

    // Standard Calculator Logic
    let calcCurrent = '0', calcPrevious = '', calcOp = undefined;
    const currentDisplay = document.getElementById('calc-current'), prevDisplay = document.getElementById('calc-previous');

    function updateCalcDisplay() {
        if(!currentDisplay) return;
        currentDisplay.textContent = calcCurrent;
        prevDisplay.textContent = calcOp != null ? `${calcPrevious} ${calcOp}` : '';
    }

    window.calcAction = (type, val) => {
        if (type === 'clear') { calcCurrent = '0'; calcPrevious = ''; calcOp = undefined; }
        else if (type === 'delete') { calcCurrent = calcCurrent.toString().slice(0, -1); if (calcCurrent === '') calcCurrent = '0'; }
        else if (type === 'number') {
            if (val === '.' && calcCurrent.includes('.')) return;
            if (calcCurrent === '0' && val !== '.') calcCurrent = val; else calcCurrent += val;
        }
        else if (type === 'operator') {
            if (calcCurrent === '') return;
            if (calcPrevious !== '') window.calcAction('calculate');
            calcOp = val; calcPrevious = calcCurrent; calcCurrent = '0';
        }
        else if (type === 'calculate') {
            const prev = parseFloat(calcPrevious), current = parseFloat(calcCurrent);
            if (isNaN(prev) || isNaN(current)) return;
            let computation;
            switch (calcOp) {
                case '+': computation = prev + current; break;
                case '-': computation = prev - current; break;
                case '*': computation = prev * current; break;
                case '/': computation = current === 0 ? "Error" : prev / current; break;
                default: return;
            }
            calcCurrent = computation !== "Error" ? Math.round(computation * 100000000) / 100000000 : computation;
            calcOp = undefined; calcPrevious = '';
        }
        updateCalcDisplay();
    };
}
// ==========================================
// QR & UTILITIES ENGINE
// ==========================================
function initQRTools() {
    const view = document.getElementById('view-qr');
    if (!view) return;

    // View Elements
    const btnGen = document.getElementById('mode-btn-generate');
    const btnDec = document.getElementById('mode-btn-decode');
    const viewGen = document.getElementById('qr-workspace-generate');
    const viewDec = document.getElementById('qr-workspace-decode');

    // Generator Elements
    const typeSelect = document.getElementById('qr-type-select');
    const formsContainer = document.getElementById('qr-forms-container');
    const imgContainer = document.getElementById('qr-container');
    const downloadBtn = document.getElementById('download-qr-btn');

    // Decoder Elements
    const dropZone = document.getElementById('qr-drop-zone');
    const fileInput = document.getElementById('qr-file-input');
    const decodeName = document.getElementById('qr-decode-name');
    const decodeResult = document.getElementById('qr-decode-result');
    const decodeActions = document.getElementById('qr-decode-actions');
    const copyBtn = document.getElementById('qr-copy-btn');
    const actionBtn = document.getElementById('qr-action-btn');

    // --- MODE SWITCHING ---
    function switchMode(mode) {
        if (mode === 'generate') {
            viewGen.classList.remove('hidden'); viewDec.classList.add('hidden');
            btnGen.style.background = 'var(--accent)'; btnGen.style.color = 'black'; btnGen.classList.add('shadow-md');
            btnDec.style.background = 'transparent'; btnDec.style.color = '#9ca3af'; btnDec.classList.remove('shadow-md');
        } else {
            viewGen.classList.add('hidden'); viewDec.classList.remove('hidden');
            btnDec.style.background = 'var(--accent)'; btnDec.style.color = 'black'; btnDec.classList.add('shadow-md');
            btnGen.style.background = 'transparent'; btnGen.style.color = '#9ca3af'; btnGen.classList.remove('shadow-md');
        }
    }

    // Prevent duplicated listeners on hot-reloads
    const cloneGen = btnGen.cloneNode(true); btnGen.parentNode.replaceChild(cloneGen, btnGen);
    const cloneDec = btnDec.cloneNode(true); btnDec.parentNode.replaceChild(cloneDec, btnDec);
    cloneGen.addEventListener('click', () => switchMode('generate'));
    cloneDec.addEventListener('click', () => switchMode('decode'));

    // --- GENERATOR LOGIC ---
    const formTemplates = {
        'link': `
            <label class="block text-xs font-semibold mb-1 text-gray-400">Website URL</label>
            <input type="text" id="qr-input-link" placeholder="https://example.com" class="w-full bg-black/30 p-3 rounded-xl outline-none text-sm qr-trigger" style="border: 1px solid var(--border-soft); color: var(--text-main);">
        `,
        'text': `
            <label class="block text-xs font-semibold mb-1 text-gray-400">Message / Plain Text</label>
            <textarea id="qr-input-text" placeholder="Type your message here..." class="w-full bg-black/30 p-3 rounded-xl outline-none text-sm h-32 resize-none qr-trigger custom-scrollbar" style="border: 1px solid var(--border-soft); color: var(--text-main);"></textarea>
        `,
        'wifi': `
            <div class="space-y-3">
                <div><label class="block text-xs font-semibold mb-1 text-gray-400">Network Name (SSID)</label><input type="text" id="qr-wifi-ssid" placeholder="MyWiFiNetwork" class="w-full bg-black/30 p-3 rounded-xl outline-none text-sm qr-trigger" style="border: 1px solid var(--border-soft); color: var(--text-main);"></div>
                <div><label class="block text-xs font-semibold mb-1 text-gray-400">Password</label><input type="text" id="qr-wifi-pass" placeholder="Network Password" class="w-full bg-black/30 p-3 rounded-xl outline-none text-sm qr-trigger" style="border: 1px solid var(--border-soft); color: var(--text-main);"></div>
                <div>
                    <label class="block text-xs font-semibold mb-1 text-gray-400">Security Type</label>
                    <select id="qr-wifi-type" class="w-full bg-black/30 p-3 rounded-xl outline-none text-sm qr-trigger cursor-pointer" style="border: 1px solid var(--border-soft); color: var(--text-main);">
                        <option value="WPA">WPA / WPA2</option><option value="WEP">WEP</option><option value="nopass">None</option>
                    </select>
                </div>
            </div>
        `,
        'contact': `
            <div class="space-y-3">
                <div class="grid grid-cols-2 gap-3">
                    <div><label class="block text-xs font-semibold mb-1 text-gray-400">First Name</label><input type="text" id="qr-contact-first" placeholder="John" class="w-full bg-black/30 p-2.5 rounded-xl outline-none text-sm qr-trigger" style="border: 1px solid var(--border-soft); color: var(--text-main);"></div>
                    <div><label class="block text-xs font-semibold mb-1 text-gray-400">Last Name</label><input type="text" id="qr-contact-last" placeholder="Doe" class="w-full bg-black/30 p-2.5 rounded-xl outline-none text-sm qr-trigger" style="border: 1px solid var(--border-soft); color: var(--text-main);"></div>
                </div>
                <div><label class="block text-xs font-semibold mb-1 text-gray-400">Phone Number</label><input type="tel" id="qr-contact-phone" placeholder="+1 234 567 8900" class="w-full bg-black/30 p-2.5 rounded-xl outline-none text-sm qr-trigger" style="border: 1px solid var(--border-soft); color: var(--text-main);"></div>
                <div><label class="block text-xs font-semibold mb-1 text-gray-400">Email Address</label><input type="email" id="qr-contact-email" placeholder="john@example.com" class="w-full bg-black/30 p-2.5 rounded-xl outline-none text-sm qr-trigger" style="border: 1px solid var(--border-soft); color: var(--text-main);"></div>
            </div>
        `
    };

    function generateQR() {
        let finalData = '';
        const mode = typeSelect.value;

        if (mode === 'link') { finalData = document.getElementById('qr-input-link')?.value || ''; }
        else if (mode === 'text') { finalData = document.getElementById('qr-input-text')?.value || ''; }
        else if (mode === 'wifi') {
            const ssid = document.getElementById('qr-wifi-ssid')?.value || '';
            const pass = document.getElementById('qr-wifi-pass')?.value || '';
            const type = document.getElementById('qr-wifi-type')?.value || 'WPA';
            if(ssid) finalData = `WIFI:T:${type};S:${ssid};P:${pass};H:false;;`;
        }
        else if (mode === 'contact') {
            const fName = document.getElementById('qr-contact-first')?.value || '';
            const lName = document.getElementById('qr-contact-last')?.value || '';
            const phone = document.getElementById('qr-contact-phone')?.value || '';
            const email = document.getElementById('qr-contact-email')?.value || '';
            if(fName || lName || phone) {
                finalData = `BEGIN:VCARD\nVERSION:3.0\nN:${lName};${fName}\nFN:${fName} ${lName}\nTEL:${phone}\nEMAIL:${email}\nEND:VCARD`;
            }
        }

        if (finalData.trim()) {
            const url = `https://api.qrserver.com/v1/create-qr-code/?size=512x512&data=${encodeURIComponent(finalData)}&color=000000&bgcolor=ffffff`;
            imgContainer.innerHTML = `<img src="${url}" alt="QR" class="w-full h-full object-contain rounded-xl shadow-lg" id="qr-image-result">`;
        } else {
            imgContainer.innerHTML = `<div class="w-full h-full border-4 border-black border-dashed opacity-20 rounded-xl"></div>`;
        }
    }

    typeSelect.addEventListener('change', () => {
        formsContainer.innerHTML = formTemplates[typeSelect.value];
        const triggers = document.querySelectorAll('.qr-trigger');
        triggers.forEach(el => el.addEventListener('input', generateQR));
        generateQR(); // reset image
    });

    // Initialize Generate Form
    typeSelect.dispatchEvent(new Event('change'));

    // Generator Download
    const newDownloadBtn = downloadBtn.cloneNode(true); downloadBtn.parentNode.replaceChild(newDownloadBtn, downloadBtn);
    newDownloadBtn.addEventListener('click', async () => {
        const img = document.getElementById('qr-image-result');
        if (img && img.src) {
            try {
                const response = await fetch(img.src);
                const blob = await response.blob();
                const blobUrl = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = blobUrl; a.download = 'StudentHub-QR.png';
                document.body.appendChild(a); a.click(); document.body.removeChild(a);
                window.URL.revokeObjectURL(blobUrl);
            } catch (error) { alert("Could not download QR code. Please try again."); }
        } else { alert("Please generate a QR code first!"); }
    });

    // --- DECODER LOGIC ---
    function processDecodeFile(file) {
        decodeName.textContent = file.name;
        decodeName.style.color = "var(--accent)";
        decodeResult.value = "Extracting data from image...";
        decodeActions.classList.add('hidden');

        const formData = new FormData();
        formData.append('file', file);

        fetch('https://api.qrserver.com/v1/read-qr-code/', { method: 'POST', body: formData })
        .then(response => response.json())
        .then(data => {
            const rawData = data[0]?.symbol[0]?.data;
            if (rawData) {
                decodeResult.value = rawData;
                decodeActions.classList.remove('hidden');

                // Smart Action Button
                actionBtn.classList.add('hidden');
                if (rawData.startsWith('http://') || rawData.startsWith('https://')) {
                    actionBtn.classList.remove('hidden');
                    actionBtn.textContent = "Open Link in Browser";
                    actionBtn.onclick = () => window.open(rawData, '_blank');
                } else if (rawData.startsWith('WIFI:')) {
                    actionBtn.classList.remove('hidden');
                    actionBtn.textContent = "Network Credentials Found";
                    actionBtn.onclick = () => alert("To connect, copy the password above or scan natively with your phone.");
                } else if (rawData.startsWith('BEGIN:VCARD')) {
                    actionBtn.classList.remove('hidden');
                    actionBtn.textContent = "Download Contact Card";
                    actionBtn.onclick = () => {
                        const blob = new Blob([rawData], { type: "text/vcard" });
                        const url = window.URL.createObjectURL(blob);
                        const a = document.createElement('a'); a.href = url; a.download = "contact.vcf"; a.click();
                    };
                }

                // Setup Copy
                copyBtn.onclick = () => {
                    navigator.clipboard.writeText(rawData);
                    copyBtn.textContent = "Copied!";
                    setTimeout(() => copyBtn.textContent = "Copy to Clipboard", 2000);
                };

            } else {
                decodeResult.value = "Error: Could not detect a valid QR code in this image.";
            }
        })
        .catch(err => {
            decodeResult.value = "Error: Failed to connect to decoding engine.";
        });
    }

    const newDropZone = dropZone.cloneNode(true); dropZone.parentNode.replaceChild(newDropZone, dropZone);
    const newFileInput = fileInput.cloneNode(true); fileInput.parentNode.replaceChild(newFileInput, fileInput);

    newDropZone.addEventListener('click', () => newFileInput.click());
    newDropZone.addEventListener('dragover', (e) => { e.preventDefault(); newDropZone.style.borderColor = "var(--accent)"; });
    newDropZone.addEventListener('dragleave', () => { newDropZone.style.borderColor = "var(--border-strong)"; });
    newDropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        newDropZone.style.borderColor = "var(--border-strong)";
        if (e.dataTransfer.files.length > 0) processDecodeFile(e.dataTransfer.files[0]);
    });
    newFileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) processDecodeFile(e.target.files[0]);
    });
}
// ==========================================
// MODULAR UNIVERSAL CONVERTER LOGIC
// ==========================================
let selectedFile = null;
let activeModule = null;

const EXACT_MAPPINGS = {
    'docx': ['PDF', 'TXT', 'RTF', 'ODT'],
    'doc': ['PDF', 'TXT', 'DOCX'],
    'pdf': ['DOCX', 'TXT', 'HTML'],
    'txt': ['PDF', 'DOCX'],
    'rtf': ['PDF', 'DOCX'],
    'odt': ['DOCX', 'PDF'],
    'xlsx': ['CSV', 'PDF', 'ODS'],
    'xls': ['XLSX', 'CSV', 'PDF'],
    'csv': ['XLSX', 'PDF'],
    'ods': ['XLSX', 'PDF'],
    'pptx': ['PDF', 'PNG', 'JPG', 'ODP'],
    'ppt': ['PPTX', 'PDF'],
    'odp': ['PPTX', 'PDF'],
    'png': ['JPG', 'WEBP', 'PDF', 'SVG'],
    'jpg': ['PNG', 'WEBP', 'PDF'],
    'jpeg': ['PNG', 'WEBP', 'PDF'],
    'webp': ['PNG', 'JPG', 'PDF'],
    'svg': ['PNG', 'JPG', 'PDF'],
    'bmp': ['PNG', 'JPG', 'PDF'],
    'heic': ['JPG', 'PNG'],
    'mp3': ['WAV', 'AAC', 'FLAC'],
    'wav': ['MP3', 'AAC', 'FLAC'],
    'aac': ['MP3', 'WAV'],
    'flac': ['MP3', 'WAV'],
    'ogg': ['MP3', 'WAV'],
    'mp4': ['AVI', 'MOV', 'MKV', 'WEBM'],
    'avi': ['MP4', 'MOV'],
    'mov': ['MP4', 'AVI'],
    'mkv': ['MP4', 'AVI'],
    'webm': ['MP4', 'MKV']
};

window.openConverterCategory = function(moduleType, title, formats) {
    activeModule = moduleType;
    document.getElementById('converter-categories').classList.add('hidden');
    document.getElementById('converter-workspace').classList.remove('hidden');
    document.getElementById('converter-workspace').classList.add('flex');

    const iconStr = title.split(' ')[0];
    const textStr = title.substring(iconStr.length).trim();
    document.getElementById('workspace-icon').textContent = iconStr;
    document.getElementById('workspace-title').textContent = textStr;
    document.getElementById('workspace-formats').textContent = formats;

    selectedFile = null;
    document.getElementById('file-name-display').textContent = "Click or drag file here";
    document.getElementById('file-instruction').textContent = "Secure local processing.";
    document.getElementById('upload-icon').classList.add('animate-pulse');
    document.getElementById('config-container').classList.add('hidden');
    document.getElementById('convert-btn').classList.add('hidden');
    document.getElementById('status-area').classList.add('hidden');
    document.getElementById('download-btn').classList.add('hidden');
    document.getElementById('drop-zone').classList.remove('p-8');
    document.getElementById('drop-zone').classList.add('p-10');
};

window.closeConverterCategory = function() {
    document.getElementById('converter-workspace').classList.add('hidden');
    document.getElementById('converter-workspace').classList.remove('flex');
    document.getElementById('converter-categories').classList.remove('hidden');
    activeModule = null;
};

const dropZone = document.getElementById('drop-zone');
const fileInputCv = document.getElementById('file-input');
const formatSelect = document.getElementById('format-select');
const convertBtn = document.getElementById('convert-btn');

document.addEventListener('paste', (e) => {
    if (!document.getElementById('view-converter').classList.contains('hidden') && activeModule !== null) {
        for (let item of e.clipboardData.items) if (item.kind === 'file') analyzeFile(item.getAsFile());
    }
});

if (dropZone) {
    dropZone.addEventListener('click', () => fileInputCv.click());
    dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.style.transform = "scale(1.02)"; dropZone.style.borderColor = "var(--accent)"; });
    dropZone.addEventListener('dragleave', () => { dropZone.style.transform = "scale(1)"; dropZone.style.borderColor = "var(--border-strong)"; });
    dropZone.addEventListener('drop', (e) => { e.preventDefault(); dropZone.style.transform = "scale(1)"; dropZone.style.borderColor = "var(--border-strong)"; if (e.dataTransfer.files.length > 0) analyzeFile(e.dataTransfer.files[0]); });
}
if (fileInputCv) fileInputCv.addEventListener('change', (e) => { if (e.target.files.length > 0) analyzeFile(e.target.files[0]); });

function analyzeFile(file) {
    selectedFile = file;
    const ext = file.name.split('.').pop().toLowerCase();

    if (!EXACT_MAPPINGS[ext]) {
        alert("Unsupported file extension for this module: ." + ext);
        selectedFile = null;
        return;
    }

    document.getElementById('file-name-display').textContent = file.name;
    document.getElementById('file-name-display').style.color = "var(--accent)";
    document.getElementById('file-instruction').textContent = `Size: ${(file.size / 1024 / 1024).toFixed(2)} MB`;
    document.getElementById('upload-icon').classList.remove('animate-pulse');
    dropZone.classList.remove('p-10'); dropZone.classList.add('p-8');

    buildConfigUI(ext);
}

function buildConfigUI(ext) {
    formatSelect.innerHTML = '';

    const targets = EXACT_MAPPINGS[ext];
    targets.forEach(f => {
        let opt = document.createElement('option');
        opt.value = f;
        opt.innerHTML = `Convert to ${f}`;
        formatSelect.appendChild(opt);
    });

    formatSelect.disabled = false;

    ['ai-override-panel', 'ocr-override-panel'].forEach(id => { const p = document.getElementById(id); if(p) p.classList.add('hidden'); });
    if(document.getElementById('force-ai-toggle')) document.getElementById('force-ai-toggle').checked = false;
    if(document.getElementById('force-ocr-toggle')) document.getElementById('force-ocr-toggle').checked = false;

    if (activeModule === 'document') document.getElementById('ai-override-panel')?.classList.remove('hidden');
    if (activeModule === 'image') document.getElementById('ocr-override-panel')?.classList.remove('hidden');

    document.getElementById('config-container').classList.remove('hidden');
    setTimeout(() => {
        document.getElementById('config-container').classList.remove('opacity-0', 'translate-y-4');
    }, 50);

    document.getElementById('status-area').classList.add('hidden');
    document.getElementById('download-btn').classList.add('hidden');
    convertBtn.classList.remove('hidden');
    convertBtn.innerHTML = "Execute Conversion";
}

window.toggleAIBrain = function() {
    const toggle = document.getElementById('force-ai-toggle'); toggle.checked = !toggle.checked;
    if (toggle.checked) {
        formatSelect.innerHTML = '<option value="MD">Extract to Markdown (AI)</option>'; formatSelect.disabled = true;
        convertBtn.innerHTML = "🧠 Generate AI Extraction";
    } else {
        if (selectedFile) buildConfigUI(selectedFile.name.split('.').pop().toLowerCase());
    }
};

window.toggleOCRScanner = function() {
    const toggle = document.getElementById('force-ocr-toggle'); toggle.checked = !toggle.checked;
    if (toggle.checked) {
        formatSelect.innerHTML = '<option value="DOCX">Word Document (OCR)</option><option value="PDF">PDF Document (OCR)</option><option value="TXT">Plain Text (OCR)</option>';
        convertBtn.innerHTML = "🔍 Scan & Translate OCR";
    } else {
        if (selectedFile) buildConfigUI(selectedFile.name.split('.').pop().toLowerCase());
    }
};

async function triggerSave(filename) {
    if(window.pywebview) {
        const success = await window.pywebview.api.save_file(filename);
        if(success) alert("File saved successfully!");
    } else {
        alert("Desktop environment not detected.");
    }
}

window.uploadAndConvert = function() {
    if (!selectedFile) return;

    convertBtn.classList.add('hidden');
    const statusArea = document.getElementById('status-area');
    const progressBar = document.getElementById('progress-bar');
    const statusText = document.getElementById('status-text');

    statusArea.classList.remove('hidden');
    progressBar.style.width = '30%'; progressBar.style.background = 'var(--accent)';
    statusText.textContent = 'Processing Locally...'; statusText.style.color = "var(--accent)";

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('target_format', formatSelect.value);
    formData.append('force_ai', document.getElementById('force-ai-toggle')?.checked ? 'true' : 'false');
    formData.append('force_ocr', document.getElementById('force-ocr-toggle')?.checked ? 'true' : 'false');

    fetch('/convert', { method: 'POST', body: formData })
    .then(r => r.json()).then(data => {
        if (data.error) throw new Error(data.error);
        progressBar.style.width = '100%'; progressBar.style.background = '#22c55e';
        statusText.textContent = 'Operation Successful!'; statusText.style.color = "#22c55e";

        const dBtn = document.getElementById('download-btn');
        dBtn.onclick = (e) => { e.preventDefault(); triggerSave(data.filename); };
        dBtn.classList.remove('hidden');
    }).catch(error => {
        progressBar.style.width = '100%'; progressBar.style.background = '#ef4444';
        statusText.textContent = 'Error: ' + error.message; statusText.style.color = "#ef4444";
        setTimeout(() => {
            statusArea.classList.add('hidden');
            convertBtn.classList.remove('hidden');
        }, 3000);
    });
};