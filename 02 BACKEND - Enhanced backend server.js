const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const compression = require('compression');

const app = express();

// Security Middleware
app.use(helmet());
app.use(compression());
app.use(cors({ origin: 'http://localhost:3000', credentials: true }));
app.use(express.json({ limit: '10mb' }));

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use('/api/', limiter);

// MongoDB
mongoose.connect('mongodb://127.0.0.1:27017/ghostprotocol');

// Schemas
const UserSchema = new mongoose.Schema({
  email: { type: String, unique: true, required: true },
  username: { type: String, unique: true, required: true },
  password: { type: String, required: true },
  avatar: String,
  isOnline: { type: Boolean, default: false },
  lastSeen: { type: Date, default: Date.now }
});

const PostSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  content: String,
  fileUrl: String,
  fileType: String,
  filename: String,
  likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  comments: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    text: String,
    createdAt: { type: Date, default: Date.now }
  }],
  createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', UserSchema);
const Post = mongoose.model('Post', PostSchema);

// Multer
const storage = multer.diskStorage({
  destination: 'uploads/',
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});

const upload = multer({ 
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/gif', 'video/mp4', 'video/webm'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Invalid file type'), false);
  }
});

// Auth Middleware
const auth = (req, res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No token' });
  
  jwt.verify(token, process.env.JWT_SECRET || 'ghostprotocol2024', (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    req.user = user;
    next();
  });
};

// Routes
app.post('/api/register', async (req, res) => {
  try {
    const { email, username, password } = req.body;
    const hashed = await bcrypt.hash(password, 12);
    const user = new User({ email, username, password: hashed });
    await user.save();
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET || 'ghostprotocol2024');
    res.json({ token, user: { id: user._id, username, email } });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user || !await bcrypt.compare(password, user.password)) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET || 'ghostprotocol2024');
    res.json({ token, user: { id: user._id, username: user.username, email } });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/posts', auth, upload.single('file'), async (req, res) => {
  try {
    const post = new Post({
      userId: req.user.id,
      content: req.body.content || '',
      fileUrl: req.file ? `/uploads/${req.file.filename}` : '',
      fileType: req.file?.mimetype || '',
      filename: req.file?.originalname || ''
    });
    await post.save();
    const populated = await Post.findById(post._id).populate('userId', 'username avatar');
    res.json(populated);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/posts', auth, async (req, res) => {
  const posts = await Post.find()
    .populate('userId', 'username avatar isOnline')
    .populate('likes', 'username')
    .sort({ createdAt: -1 })
    .limit(20);
  res.json(posts);
});

app.post('/api/posts/:id/like', auth, async (req, res) => {
  const post = await Post.findById(req.params.id);
  if (post.likes.includes(req.user.id)) {
    post.likes.pull(req.user.id);
  } else {
    post.likes.push(req.user.id);
  }
  await post.save();
  const populated = await Post.findById(req.params.id).populate('userId', 'username');
  res.json(populated);
});

app.post('/api/posts/:id/comment', auth, async (req, res) => {
  const post = await Post.findById(req.params.id);
  post.comments.push({
    userId: req.user.id,
    text: req.body.text
  });
  await post.save();
  const populated = await Post.findById(req.params.id).populate('userId', 'username');
  res.json(populated);
});

// Serve files
app.use('/uploads', express.static('uploads'));

app.listen(5000, () => console.log('👻 Ghost Protocol running on port 5000'));