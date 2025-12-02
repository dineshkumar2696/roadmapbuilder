const express = require('express');
const path = require('path');
const fs = require('fs');
const bodyParser = require('body-parser');
const session = require('express-session');
const methodOverride = require('method-override');

const app = express();
const DATA_FILE = path.join(__dirname, 'data', 'roadmaps.json');

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(methodOverride('_method'));
app.use(session({
  secret: 'verysecretkey123',
  resave: false,
  saveUninitialized: true
}));

// read/write JSON file
function readData() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    return { roadmaps: [] };
  }
}
function writeData(obj) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(obj, null, 2));
}

// Hardcoded credentials
const USERS = {
  user: { username: 'dinesh', password: '1456', type: 'user' },
  admin: { username: 'admin', password: '7410', type: 'admin' }
};

// expose session user to views
app.use((req, res, next) => {
  res.locals.user = req.session.user;
  next();
});

// ---------- Routes ----------

// Home (only two login buttons)
app.get('/', (req, res) => {
  res.render('index');
});

// Login
app.get('/login', (req, res) => res.render('login', { error: null }));

app.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (username === USERS.admin.username && password === USERS.admin.password) {
    req.session.user = { username: USERS.admin.username, type: 'admin' };
    return res.redirect('/admin');
  }
  if (username === USERS.user.username && password === USERS.user.password) {
    req.session.user = { username: USERS.user.username, type: 'user' };
    return res.redirect('/roadmaps');
  }
  return res.render('login', { error: 'Invalid credentials' });
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

// auth helpers
function requireAdmin(req, res, next) {
  if (req.session.user && req.session.user.type === 'admin') return next();
  return res.redirect('/login');
}
function requireUser(req, res, next) {
  if (req.session.user && req.session.user.type === 'user') return next();
  return res.redirect('/login');
}

// ---------- User routes ----------

app.get('/roadmaps', requireUser, (req, res) => {
  const data = readData();
  res.render('roadmap', { roadmaps: data.roadmaps });
});

app.get('/roadmap/:rid', requireUser, (req, res) => {
  const rid = Number(req.params.rid);
  const data = readData();
  const roadmap = data.roadmaps.find(r => r.id === rid);
  if (!roadmap) return res.status(404).send('Roadmap not found');
  res.render('roadmap_steps', { roadmap });
});

app.get('/roadmap/:rid/step/:sid', requireUser, (req, res) => {
  const rid = Number(req.params.rid), sid = Number(req.params.sid);
  const data = readData();
  const roadmap = data.roadmaps.find(r => r.id === rid);
  if (!roadmap) return res.status(404).send('Roadmap not found');
  const step = roadmap.steps.find(s => s.id === sid);
  if (!step) return res.status(404).send('Step not found');
  res.render('step_edit', { step, roadmap, userView: true });
});

// ---------- Admin routes ----------

app.get('/admin', requireAdmin, (req, res) => {
  const data = readData();
  res.render('admin_dashboard', { roadmaps: data.roadmaps });
});

app.get('/admin/roadmap/new', requireAdmin, (req, res) => {
  res.render('admin_roadmap', { roadmap: null });
});

app.get('/admin/roadmap/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const data = readData();
  const roadmap = data.roadmaps.find(r => r.id === id);
  if (!roadmap) return res.status(404).send('Roadmap not found');
  res.render('admin_roadmap', { roadmap });
});

app.post('/admin/roadmap/save', requireAdmin, (req, res) => {
  const { id, title, description } = req.body;

  const rawTitles = req.body.stepTitles;
  const rawContents = req.body.stepContents;

  const stepTitles = Array.isArray(rawTitles) ? rawTitles : rawTitles ? [rawTitles] : [];
  const stepContents = Array.isArray(rawContents) ? rawContents : rawContents ? [rawContents] : [];

  const data = readData();

  if (id) {
    const roadmap = data.roadmaps.find(r => r.id === Number(id));
    if (!roadmap) return res.status(404).send('Roadmap not found');
    roadmap.title = title;
    roadmap.description = description;
    roadmap.steps = [];
    for (let i = 0; i < stepTitles.length; i++) {
      roadmap.steps.push({
        id: i + 1,
        title: stepTitles[i] || `Step ${i+1}`,
        content: stepContents[i] || '',
        order: i + 1
      });
    }
  } else {
    const newId = data.roadmaps.length ? Math.max(...data.roadmaps.map(r => r.id)) + 1 : 1;
    const roadmap = { id: newId, title, description, steps: [] };
    for (let i = 0; i < stepTitles.length; i++) {
      roadmap.steps.push({
        id: i + 1,
        title: stepTitles[i] || `Step ${i+1}`,
        content: stepContents[i] || '',
        order: i + 1
      });
    }
    data.roadmaps.push(roadmap);
  }

  writeData(data);
  return res.redirect('/admin');
});

app.get('/admin/roadmap/:rid/step/:sid', requireAdmin, (req, res) => {
  const rid = Number(req.params.rid), sid = Number(req.params.sid);
  const data = readData();
  const roadmap = data.roadmaps.find(r => r.id === rid);
  if (!roadmap) return res.status(404).send('Roadmap not found');
  const step = roadmap.steps.find(s => s.id === sid);
  if (!step) return res.status(404).send('Step not found');
  res.render('step_edit', { step, roadmap, userView: false });
});

app.post('/admin/roadmap/:rid/step/:sid', requireAdmin, (req, res) => {
  const rid = Number(req.params.rid), sid = Number(req.params.sid);
  const { content } = req.body;
  const data = readData();
  const roadmap = data.roadmaps.find(r => r.id === rid);
  if (!roadmap) return res.status(404).send('Roadmap not found');
  const step = roadmap.steps.find(s => s.id === sid);
  if (!step) return res.status(404).send('Step not found');
  step.content = content;
  writeData(data);
  res.redirect(`/admin/roadmap/${rid}`);
});

// ---------- Admin delete roadmap ----------
app.post('/admin/roadmap/:id/delete', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const data = readData();
  const index = data.roadmaps.findIndex(r => r.id === id);
  if (index === -1) return res.status(404).send('Roadmap not found');
  
  data.roadmaps.splice(index, 1); // remove the roadmap
  writeData(data);
  
  res.redirect('/admin'); // back to admin dashboard
});

// start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
