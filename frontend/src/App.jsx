
import React, { useEffect, useState, useRef } from 'react'
import axios from 'axios'
import './styles.css'

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:5000';

export default function App() {
  // state
  const [items, setItems] = useState([]);
  const [cart, setCart] = useState([]);
  const [recs, setRecs] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [chatMessages, setChatMessages] = useState([
    { role: 'assistant', text: 'Hi! Ask me for a food combination (e.g., "I want food combination of spicy, juicy").' }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [loadingSearch, setLoadingSearch] = useState(false);
  const reminderTimers = useRef([]);

  useEffect(() => {
    fetchItems();
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(()=>{});
    }
    return () => {
      reminderTimers.current.forEach(t => clearTimeout(t));
    }
  }, []);

  async function fetchItems() {
    try {
      const res = await axios.get(`${API_BASE}/api/items`);
      setItems(res.data || []);
    } catch (e) { console.error(e); }
  }

  function addToCart(item) {
    setCart(prev => {
      const found = prev.find(p => p._id === item._id);
      if (found) return prev.map(p => p._id===item._id ? {...p, qty: p.qty+1} : p);
      return [...prev, {...item, qty:1}];
    });
  }

  function removeFromCart(id) {
    setCart(prev => prev.filter(p => p._id !== id));
  }

  async function getRecommendations() {
    try {
      const res = await axios.post(`${API_BASE}/api/recommend`, { cart });
      setRecs(res.data.recommendations || []);
    } catch (e) { console.error(e); }
  }

  // backend search
  async function backendSearch({ q = '', tags = [] } = {}) {
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (tags.length) params.set('tags', tags.join(','));
      const res = await axios.get(`${API_BASE}/api/search?` + params.toString());
      return res.data || [];
    } catch (e) {
      console.error(e);
      return [];
    }
  }

  // parser that matches menu-based tags (same improved parser you have)
  function parseTagsFromText(text) {
    if (!text) return { q: '', tags: [] };
    const raw = text.toLowerCase();

    const candidates = new Set();
    items.forEach(i => {
      (i.tags || []).forEach(t => candidates.add(String(t).toLowerCase()));
      if (i.category) candidates.add(String(i.category).toLowerCase());
      if (i.name) {
        const name = String(i.name).toLowerCase();
        candidates.add(name);
        name.split(/[\s/,-]+/).forEach(tok => {
          if (tok.length > 1) candidates.add(tok);
        });
      }
    });

    const extra = ['spicy','juicy','sweet','sour','salty','fried','grilled','cold','hot','juice','beverage','dessert'];
    extra.forEach(e => candidates.add(e));

    const synonyms = {
      'juice': 'juicy',
      'juices': 'juicy',
      'soda': 'cold',
      'cola': 'cold',
      'drinks': 'beverage',
      'fries': 'fried'
    };

    const candArr = Array.from(candidates).sort((a,b) => b.length - a.length);
    const found = new Set();
    candArr.forEach(c => {
      const esc = c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`\\b${esc}\\b`, 'i');
      if (re.test(raw)) {
        const mapped = synonyms[c] || c;
        found.add(mapped);
      }
    });

    Object.keys(synonyms).forEach(k => {
      const re = new RegExp(`\\b${k}\\b`, 'i');
      if (re.test(raw)) found.add(synonyms[k]);
    });

    const tags = Array.from(found).map(t => t.trim()).filter(Boolean);
    if (tags.length > 0) return { q: '', tags };

    const knownDishNames = items.map(i => (i.name||'').toLowerCase()).filter(Boolean).sort((a,b)=>b.length-a.length);
    for (const dn of knownDishNames) {
      const esc = dn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`\\b${esc}\\b`, 'i');
      if (re.test(raw)) return { q: dn, tags: [] };
    }

    return { q: text.trim(), tags: [] };
  }

  // chat send
  async function sendChatMessage(rawText) {
    if (!rawText || !rawText.trim()) return;
    const userText = rawText.trim();
    setChatMessages(prev => [...prev, { role: 'user', text: userText }]);
    setChatInput('');
    setLoadingSearch(true);

    const { q, tags } = parseTagsFromText(userText);
    const results = await backendSearch({ q: q || '', tags });

    let replyText;
    if (!results || results.length === 0) {
      replyText = 'Sorry, I couldn’t find any matching dishes.';
      setSearchResults([]);
    } else {
      // assistant reply should be the comma-separated names (no "Found X items")
      replyText = results.map(r => r.name).join(', ');
      setSearchResults(results);
    }

    setChatMessages(prev => [...prev, { role: 'assistant', text: replyText }]);
    setLoadingSearch(false);
  }

  function handleChatKey(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendChatMessage(chatInput);
    }
  }

  // reminder scheduling (same as before)
  function scheduleReminder(timeStr, message='Food Reminder') {
    const now = new Date();
    let target;
    const parsed = timeStr.trim();
    if (!parsed) return alert('Enter a valid time (e.g., 15:30 or 3:30 PM)');
    const m24 = parsed.match(/^(\d{1,2}):(\d{2})$/);
    const m12 = parsed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM|am|pm)$/);
    if (m24) {
      const hh = parseInt(m24[1],10), mm = parseInt(m24[2],10);
      target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0);
    } else if (m12) {
      let hh = parseInt(m12[1],10), mm = parseInt(m12[2],10);
      const ampm = m12[3].toLowerCase();
      if (ampm === 'pm' && hh !== 12) hh += 12;
      if (ampm === 'am' && hh === 12) hh = 0;
      target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0);
    } else {
      return alert('Time format not recognized. Use "15:30" or "3:30 PM"');
    }

    if (target <= now) target.setDate(target.getDate() + 1);
    const ms = target - now;
    if (ms <= 0 || ms > 1000*60*60*24*7) {
      return alert('Cannot schedule that time (choose nearer time).');
    }

    if ('Notification' in window) {
      if (Notification.permission === 'granted') {
        const timer = setTimeout(() => {
          try {
            new Notification(message, { body: 'Tap to open the app.' });
          } catch (e) {
            alert(message);
          }
        }, ms);
        reminderTimers.current.push(timer);
        alert('Reminder set for ' + target.toLocaleString());
      } else if (Notification.permission !== 'denied') {
        Notification.requestPermission().then(p => {
          if (p === 'granted') {
            scheduleReminder(timeStr, message);
          } else {
            const timer = setTimeout(() => alert(message), ms);
            reminderTimers.current.push(timer);
            alert('Reminder set (will use alert since notifications were denied).');
          }
        });
      } else {
        const timer = setTimeout(() => alert(message), ms);
        reminderTimers.current.push(timer);
        alert('Reminder set (notifications blocked; will use alert).');
      }
    } else {
      const timer = setTimeout(() => alert(message), ms);
      reminderTimers.current.push(timer);
      alert('Reminder set (browser does not support notifications; will use alert).');
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="logo-blob" />
          <div>
            <div className="brand-title">FoodRecs</div>
            <div className="brand-sub">Smart combos & suggestions</div>
          </div>
        </div>

        <nav className="topnav">
          <button className="nav-btn">Home</button>
          <button className="nav-btn">Orders</button>
          <button className="nav-btn explore">EXPLORE</button>
        </nav>
      </header>

      <main className="layout">
        {/* Left - Chat + Menu */}
        <section className="panel panel-left">
          <div className="chat-card">
            <div className="chat-header">
              <h3>Ask for combos</h3>
              <div className="small-muted">Type naturally — e.g., "I want spicy and juicy"</div>
            </div>

            <div className="chat-body">
              <div className="msgs" id="chat-scroll">
                {chatMessages.map((m, idx) => (
                  <div key={idx} className={`msg ${m.role === 'user' ? 'msg-user' : 'msg-assistant'}`}>
                    <div className="msg-text">{m.text}</div>
                  </div>
                ))}
              </div>

              <div className="chat-input">
                <textarea
                  className="textinput"
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  onKeyDown={handleChatKey}
                  placeholder='Try: "I want the food combination of spicy and cold"'
                />
                <div className="chat-actions">
                  <button className="btn btn-primary" onClick={() => sendChatMessage(chatInput)} disabled={loadingSearch}>
                    {loadingSearch ? 'Searching...' : 'Send'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="menu-grid">
            {searchResults.length > 0 && (
              <div className="section-title">Search Results</div>
            )}
            <div className="grid">
              {(searchResults.length > 0 ? searchResults : items).map(it => (
                <article className="food-card" key={it._id}>
                  <div className="food-top">
                    <div className="food-title">{it.name}</div>
                    <div className="food-cat">{it.category}</div>
                  </div>
                  <div className="food-tags">
                    {(it.tags || []).map(t => <span key={t} className="tag">{t}</span>)}
                  </div>
                  <div className="food-actions">
                    <button className="btn btn-outline" onClick={() => addToCart(it)}>Add</button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Right - Cart + Recommendations + Reminders */}
        <aside className="panel panel-right">
          <div className="side-card">
            <h4>Your Cart</h4>
            {cart.length === 0 ? <div className="muted">No items yet</div> :
              <ul className="cart-list">
                {cart.map(c => (
                  <li key={c._id} className="cart-item">
                    <div>{c.name} <span className="qty">x{c.qty}</span></div>
                    <button className="link-btn" onClick={() => removeFromCart(c._id)}>Remove</button>
                  </li>
                ))}
              </ul>
            }
            <div className="card-actions">
              <button className="btn btn-primary" onClick={getRecommendations} disabled={cart.length===0}>Get Suggestions</button>
            </div>
          </div>

          <div className="side-card">
            <h4>Suggestions</h4>
            {recs.length === 0 ? <div className="muted">No suggestions yet</div> :
              <ul className="rec-list">
                {recs.map(r => (
                  <li key={r.item._id} className="rec-item">
                    <div><strong>{r.item.name}</strong></div>
                    <div className="muted small">{r.reason}</div>
                    <div><button className="btn btn-outline" onClick={() => addToCart(r.item)}>Add</button></div>
                  </li>
                ))}
              </ul>
            }
          </div>

          <div className="side-card">
            <h4>Set Reminder</h4>
            <div className="muted small">Enter time (24-hour or AM/PM). Tab must remain open for notification to trigger.</div>
            <ReminderForm onSchedule={(time, msg)=>scheduleReminder(time, msg)} />
          </div>
        </aside>
      </main>

      <footer className="footer">
        <div>© {new Date().getFullYear()} FoodRecs — Interview Demo</div>
        <div className="muted small">Deploy frontend to Netlify, backend to Render/Heroku</div>
      </footer>
    </div>
  )
}

// Reminder form component
function ReminderForm({ onSchedule }) {
  const [time, setTime] = useState('');
  const [message, setMessage] = useState('Time to check your order!');
  return (
    <div className="reminder-form">
      <input placeholder="e.g., 15:30 or 3:30 PM" value={time} onChange={e=>setTime(e.target.value)} />
      <input placeholder="Reminder message" value={message} onChange={e=>setMessage(e.target.value)} />
      <button className="btn btn-primary" onClick={()=>{ if(!time) return alert('Enter time'); onSchedule(time,message); }}>Set Reminder</button>
    </div>
  )
}
