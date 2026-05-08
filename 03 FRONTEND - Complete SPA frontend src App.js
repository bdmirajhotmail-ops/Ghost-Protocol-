import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import './App.css';

const API = axios.create({ baseURL: 'http://localhost:5000/api' });

function App() {
  const [user, setUser] = useState(null);
  const [posts, setPosts] = useState([]);
  const [newPost, setNewPost] = useState({ content: '', file: null });
  const [view, setView] = useState('login');
  const fileInputRef = useRef();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      API.defaults.headers.Authorization = `Bearer ${token}`;
      loadUser().catch(() => localStorage.removeItem('token'));
    }
  }, []);

  const loadUser = async () => {
    // Mock user load - in real app fetch from /api/me
    const userData = JSON.parse(localStorage.getItem('user') || '{}');
    setUser(userData);
    fetchPosts();
  };

  const fetchPosts = async () => {
    const { data } = await API.get('/posts');
    setPosts(data);
  };

  const login = async (e) => {
    e.preventDefault();
    try {
      const { data } = await API.post('/login', {
        email: e.target.email.value,
        password: e.target.password.value
      });
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      API.defaults.headers.Authorization = `Bearer ${data.token}`;
      setUser(data.user);
      setView('feed');
      fetchPosts();
    } catch (e) {
      alert(e.response?.data?.error || 'Login failed');
    }
  };

  const register = async (e) => {
    e.preventDefault();
    try {
      const { data } = await API.post('/register', {
        email: e.target.email.value,
        username: e.target.username.value,
        password: e.target.password.value
      });
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      API.defaults.headers.Authorization = `Bearer ${data.token}`;
      setUser(data.user);
      setView('feed');
      fetchPosts();
    } catch (e) {
      alert(e.response?.data?.error || 'Registration failed');
    }
  };

  const createPost = async (e) => {
    e.preventDefault();
    const formData = new FormData();
    formData.append('content', newPost.content);
    if (newPost.file) formData.append('file', newPost.file);

    try {
      const { data } = await API.post('/posts', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setPosts([data, ...posts]);
      setNewPost({ content: '', file: null });
      fileInputRef.current.value = '';
    } catch (e) {
      alert(e.response?.data?.error || 'Post failed');
    }
  };

  const toggleLike = async (postId) => {
    const { data } = await API.post(`/posts/${postId}/like`);
    setPosts(posts.map(p => p._id === postId ? data : p));
  };

  const addComment = async (postId, text) => {
    const { data } = await API.post(`/posts/${postId}/comment`, { text });
    setPosts(posts.map(p => p._id === postId ? data : p));
  };

  const logout = () => {
    localStorage.clear();
    setUser(null);
    setView('login');
  };

  if (view === 'login') {
    return (
      <AuthView onLogin={login} onRegister={register} setView={setView} />
    );
  }

  return (
    <div className="app">
      <Header user={user} onLogout={logout} />
      <main className="main">
        <CreatePostForm 
          newPost={newPost} 
          setNewPost={setNewPost}
          onSubmit={createPost}
          fileInputRef={fileInputRef}
        />
        <Feed posts={posts} onLike={toggleLike} onComment={addComment} />
      </main>
    </div>
  );
}

// Components
const AuthView = ({ onLogin, onRegister, setView }) => (
  <div className="auth">
    <div className="auth-card">
      <div className="logo">
        <h1>👻</h1>
        <h2>Ghost Protocol</h2>
      </div>
      
      <div className="auth-tabs">
        <button className="tab active" onClick={() => setView('login')}>
          Login
        </button>
        <button className="tab" onClick={() => setView('register')}>
          Sign Up
        </button>
      </div>

      <form onSubmit={setView === 'login' ? onLogin : onRegister} className="auth-form">
        {setView === 'register' && (
          <input name="username" placeholder="Username" required autoComplete="username" />
        )}
        <input name="email" type="email" placeholder="Email" required autoComplete="email" />
        <input name="password" type="password" placeholder="Password" required autoComplete="current-password" />
        <button type="submit" className="btn-primary">
          {setView === 'login' ? 'Login' : 'Sign Up'}
        </button>
      </form>
    </div>
  </div>
);

const Header = ({ user, onLogout }) => (
  <header className="header">
    <div className="logo">
      <h1>👻 Ghost Protocol</h1>
    </div>
    <div className="user-menu">
      <span>@{user.username}</span>
      <button onClick={onLogout} className="btn-secondary">Logout</button>
    </div>
  </header>
);

const CreatePostForm = ({ newPost, setNewPost, onSubmit, fileInputRef }) => (
  <form className="post-form" onSubmit={onSubmit}>
    <textarea
      placeholder="What's haunting you today?"
      value={newPost.content}
      onChange={(e) => setNewPost({...newPost, content: e.target.value})}
      maxLength={500}
    />
    <div className="post-actions">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={(e) => setNewPost({...newPost, file: e.target.files[0]})}
        style={{ display: 'none' }}
      />
      <button
        type="button"
        onClick={() => fileInputRef.current.click()}
        className="btn-icon"
      >
        📎
      </button>
      {newPost.file && (
        <span className="file-preview">{newPost.file.name}</span>
      )}
      <button type="submit" className="btn-primary">
        Post
      </button>
    </div>
  </form>
);

const Feed = ({ posts, onLike, onComment }) => (
  <div className="feed">
    {posts.map(post => (
      <PostCard
        key={post._id}
        post={post}
        onLike={() => onLike(post._id)}
        onComment={(text) => onComment(post._id, text)}
      />
    ))}
  </div>
);

const PostCard = ({ post, onLike, onComment }) => {
  const [showComments, setShowComments] = useState(false);
  const [newComment, setNewComment] = useState('');

  return (
    <article className="post">
      <div className="post-header">
        <div className="user-info">
          <img src={post.userId?.avatar || '/avatar.png'} alt="avatar" />
          <div>
            <h3>@{post.userId?.username}</h3>
            <time>{new Date(post.createdAt).toLocaleString()}</time>
          </div>
        </div>
      </div>

      {post.content && <p className="post-content">{post.content}</p>}
      
      {post.fileUrl && (
        <div className="post-media">
          {post.fileType?.startsWith('video/') ? (
            <video controls src={`http://localhost:5000${post.fileUrl}`} />
          ) : (
            <img src={`http://localhost:5000${post.fileUrl}`} alt={post.filename} />
          )}
          {post.filename && <small>{post.filename}</small>}
        </div>
      )}

      <div className="post-actions">
        <button onClick={onLike} className="action-btn">
          ❤️ {post.likes?.length || 0}
        </button>
        <button 
          onClick={() => setShowComments(!showComments)}
          className="action-btn"
        >
          💬 {post.comments?.length || 0}
        </button>
      </div>

      {showComments && (
        <div className="comments">
          {post.comments?.map((c, i) => (
            <div key={i} className="comment">
              <strong>@{c.userId?.username}:</strong> {c.text}
            </div>
          ))}
          <form 
            onSubmit={(e) => {
              e.preventDefault();
              if (newComment.trim()) {
                onComment(newComment);
                setNewComment('');
              }
            }}
            className="comment-form"
          >
            <input
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Add a comment..."
            />
            <button type="submit">Post</button>
          </form>
        </div>
      )}
    </article>
  );
};

export default App;