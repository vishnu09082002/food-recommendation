require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const { MongoClient, ObjectId } = require('mongodb');

const app = express();
app.use(cors());
app.use(bodyParser.json());

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || '';

// Simple seed data (fallback if no DB)
const seedItems = [
  // Mains - Indian / heavy
  { _id: 'm1', name: 'Hyderabadi Biryani', category: 'main', tags: ['heavy','spicy','meat','rice'] },
  { _id: 'm2', name: 'Chicken Curry', category: 'main', tags: ['spicy','gravy','meat'] },
  { _id: 'm3', name: 'Paneer Butter Masala', category: 'main', tags: ['vegetarian','rich','mild'] },
  { _id: 'm4', name: 'Veg Pulao', category: 'main', tags: ['vegetarian','rice','mild'] },
  { _id: 'm5', name: 'Egg Fried Rice', category: 'main', tags: ['fried','egg','rice'] },

  // Mains - International
  { _id: 'm6', name: 'Margherita Pizza', category: 'main', tags: ['cheesy','vegetarian','baked'] },
  { _id: 'm7', name: 'Pepperoni Pizza', category: 'main', tags: ['cheesy','spicy','meat'] },
  { _id: 'm8', name: 'Chicken Burger', category: 'main', tags: ['fried','meat','juicy'] },
  { _id: 'm9', name: 'Grilled Chicken Wrap', category: 'main', tags: ['grilled','meat','healthy'] },
  { _id: 'm10', name: 'Pasta Alfredo', category: 'main', tags: ['creamy','vegetarian','comfort'] },

  // Sides & Snacks
  { _id: 's1', name: 'French Fries', category: 'side', tags: ['fried','salty'] },
  { _id: 's2', name: 'Onion Rings', category: 'side', tags: ['fried','salty'] },
  { _id: 's3', name: 'Samosa (2pcs)', category: 'side', tags: ['fried','spicy','snack'] },
  { _id: 's4', name: 'Raita', category: 'side', tags: ['cooling','digestion','probiotic'] },
  { _id: 's5', name: 'Curd', category: 'side', tags: ['probiotic','digestion'] },

  // Salads & Healthy
  { _id: 'sal1', name: 'Cucumber Salad', category: 'salad', tags: ['fresh','digestion','light'] },
  { _id: 'sal2', name: 'Greek Salad', category: 'salad', tags: ['fresh','healthy','vegetarian'] },
  { _id: 'sal3', name: 'Carrot Salad', category: 'salad', tags: ['fiber','fresh','digestion'] },

  // Beverages (cold / juices / hot)
  { _id: 'b1', name: 'Sprite', category: 'beverage', tags: ['soda','cold','refreshing'] },
  { _id: 'b2', name: 'Pepsi', category: 'beverage', tags: ['soda','cold'] },
  { _id: 'b3', name: 'Mango Juice', category: 'beverage', tags: ['juicy','sweet','fruit'] },
  { _id: 'b4', name: 'Lemon Water', category: 'beverage', tags: ['digestion','light','refreshing'] },
  { _id: 'b5', name: 'Masala Chai', category: 'beverage', tags: ['hot','comfort'] },

  // Desserts
  { _id: 'd1', name: 'Gulab Jamun (2pcs)', category: 'dessert', tags: ['sweet','dessert'] },
  { _id: 'd2', name: 'Chocolate Brownie', category: 'dessert', tags: ['sweet','chocolate'] },
  { _id: 'd3', name: 'Ice Cream (Vanilla)', category: 'dessert', tags: ['cold','sweet'] },

  // Combos / Quick meals
  { _id: 'c1', name: 'Biryani + Raita Combo', category: 'combo', tags: ['heavy','spicy','cooling'] },
  { _id: 'c2', name: 'Burger + Fries', category: 'combo', tags: ['fried','juicy','salty'] },

  // Light bites
  { _id: 'l1', name: 'Veg Sandwich', category: 'snack', tags: ['light','vegetarian','fresh'] },
  { _id: 'l2', name: 'Chicken Shawarma', category: 'snack', tags: ['juicy','spicy','meat'] },

  // Drinks / Smoothies
  { _id: 'dr1', name: 'Strawberry Smoothie', category: 'beverage', tags: ['juicy','sweet','fruit'] },
  { _id: 'dr2', name: 'Cold Coffee', category: 'beverage', tags: ['cold','sweet','coffee'] }
];


let dbClient = null;
let itemsCollection = null;

async function connectDB() {
  if (!MONGODB_URI) {
    console.log('No MONGODB_URI provided — using in-memory seed data.');
    return;
  }
  try {
    dbClient = new MongoClient(MONGODB_URI);
    await dbClient.connect();
    const db = dbClient.db(process.env.MONGODB_DB || 'foodrecommender');
    itemsCollection = db.collection('items');
    console.log('Connected to MongoDB');
  } catch (err) {
    console.error('MongoDB connection failed, falling back to seed data.', err);
    dbClient = null;
    itemsCollection = null;
  }
}

// Utility: fetch items (from DB if available)
async function fetchItems() {
  if (itemsCollection) {
    return await itemsCollection.find().toArray();
  } else {
    return seedItems;
  }
}

// GET /api/items -> list all items (seeded)
app.get('/api/items', async (req, res) => {
  const items = await fetchItems();
  res.json(items);
});

// POST /api/recommend
// Body: { cart: [{ id, name, qty }], preferences: { diet: 'veg' } }
// Responds with recommendations (rule-based)
app.post('/api/recommend', async (req, res) => {
  const { cart = [], preferences = {} } = req.body;
  const items = await fetchItems();

  // Flatten cart names
  const cartNames = cart.map(c => (c.name || '').toLowerCase());

  // Basic rule-based engine:
  // - If cart has 'biryani' or 'pulao' -> suggest cooling / digestion items (curd, raita, cucumber salad, lemon water)
  // - If cart has 'fried' or 'fries' -> suggest something fresh or probiotic
  // - If cart has a 'soda' beverage -> suggest water or curd
  // - If cart contains heavy/spicy -> suggest digestion helpers
  const suggestions = new Map();

  function addSuggestion(item, reason) {
    if (!item) return;
    suggestions.set(item._id || item.id || item.name, { item, reason });
  }

  // Helper to find item by tag or category or name
  const findBy = (predicate) => items.find(predicate);

  // Check rules
  if (cartNames.some(n => n.includes('biryani') || n.includes('pulao') || n.includes('biriyani'))) {
    ['curd','raita','cucumber salad','lemon water','carrot salad'].forEach(name => {
      const it = items.find(i => i.name.toLowerCase().includes(name));
      if (it) addSuggestion(it, 'Helps digestion after heavy/spicy main course');
    });
  }

  if (cartNames.some(n => n.includes('fries') || n.includes('fried'))) {
    const it = items.find(i => i.tags && i.tags.includes('fresh')) || items.find(i => i.category === 'salad');
    if (it) addSuggestion(it, 'Fresh item to balance fried food');
  }

  if (cartNames.some(n => n.includes('sprite') || n.includes('cola') || n.includes('soda'))) {
    const it = items.find(i => i.name.toLowerCase().includes('lemon water')) || items.find(i => i.name.toLowerCase().includes('curd'));
    if (it) addSuggestion(it, 'Soda is sugary; add a light digestif or water');
  }

  // Generic: if no suggestions, propose popular healthy items
  if (suggestions.size === 0) {
    const healthy = items.filter(i => i.tags && i.tags.includes('digestion')).slice(0,3);
    healthy.forEach(it => addSuggestion(it, 'General healthy suggestion'));
  }

  // Convert to array
  const result = Array.from(suggestions.values()).map(s => ({ item: s.item, reason: s.reason }));

  res.json({ recommendations: result });
});

// POST /api/seed -> insert seed items into MongoDB (optional, for easy seeding)
app.post('/api/seed', async (req, res) => {
  if (!itemsCollection) return res.status(400).json({ error: 'No DB connected' });
  try {
    await itemsCollection.deleteMany({});
    await itemsCollection.insertMany(seedItems.map(i => ({ ...i })));
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
// GET /api/search?tags=spicy,juicy or ?q=biryani
app.get('/api/search', async (req, res) => {
  const q = (req.query.q || '').toLowerCase();
  const tags = (req.query.tags || '')
    .split(',')
    .map(t => t.trim().toLowerCase())
    .filter(Boolean);
  const items = await fetchItems();

  // Start with all items, then filter by q and/or tags
  let results = items;

  // text query filter (search name substring)
  if (q) {
    results = results.filter(i => (i.name || '').toLowerCase().includes(q));
  }

  // if tags provided, require item to match ALL tags (AND behavior)
  if (tags.length > 0) {
    results = results.filter(i => {
      const itemTags = (i.tags || []).map(t => t.toLowerCase());
      const nameAndCategory = [(i.name || '').toLowerCase(), (i.category || '').toLowerCase()];
      return tags.some(tag =>
        itemTags.includes(tag) || nameAndCategory.some(x => x.includes(tag))
      );
    });
  }

  res.json(results);
});

// Health
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// Start
connectDB().then(() => {
  app.listen(PORT, () => console.log('Backend running on port', PORT));
}).catch(err => {
  console.error(err);
  app.listen(PORT, () => console.log('Backend running on port', PORT));
});
