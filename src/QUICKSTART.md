# ⚡ Quick Start Guide

Get the Cricket Auction app running in 5 minutes!

## Option 1: Fastest Setup (Recommended)

### Step 1: Open Terminal
```bash
cd ~/Desktop
mkdir cricket-auction
cd cricket-auction
```

### Step 2: Create React App
```bash
npx create-react-app .
```
*This takes 2-3 minutes - grab some water! ☕*

### Step 3: Install Icon Library
```bash
npm install lucide-react
```

### Step 4: Copy Files
Copy these files into `src/` folder:
- `CricketAuction.jsx`
- `CricketAuction.css`
- `App.jsx`
- `App.css`
- `index.jsx` → Keep as is or replace `index.js`

### Step 5: Run
```bash
npm start
```

✅ App opens at `http://localhost:3000`

---

## Option 2: Vite (Even Faster)

```bash
npm create vite@latest cricket-auction -- --template react
cd cricket-auction
npm install
npm install lucide-react

# Copy component files to src/
npm run dev
```

✅ App opens at `http://localhost:5173`

---

## Using the App (3 Steps)

### 1️⃣ Add Players
- Type player name: `Rajesh Kumar`
- For female: `Priya Sharma 👩` or `Priya Sharma (F)`
- Click "Add" or press Enter
- Repeat for all 32 players
- Click "Start Auction"

### 2️⃣ Run Auction
- Click "Pick Random Player" 
- Captains click "Bid" to place bids
- Click "Sell to [Captain]" when done
- Move to next player
- Repeat until pool empty

### 3️⃣ View Results
- See all squads and budgets
- Download JSON file (orange Download icon)
- Share with team!

---

## Key Shortcuts

| Action | How |
|--------|-----|
| Add player | Type name + Press Enter |
| Random player | Click "Pick Random Player" button |
| Place bid | Click captain's "Bid" button |
| Sell player | Click "Sell to [Captain]" button |
| Unsold player | Click "Unsold (50,000)" button |
| Save data | Click Download icon (auto-saves too) |
| Load data | Click Upload icon to import JSON |
| Reset all | Click RotateCw icon |

---

## Important Rules

- ✅ 28 players needed minimum (32 total, 4 are captains)
- ✅ 4 female associates required
- ✅ Each captain gets 100,000 points
- ✅ Base price: 5,000 points
- ✅ Each team: 8 players (1 captain + 7 auctioned)
- ✅ Each team MUST have 1 female member

---

## Bid Increment Quick Reference

| Current Bid | Next Bid Increment |
|-------------|-------------------|
| 5,000 - 20,000 | +1,000 |
| 20,001 - 30,000 | +2,000 |
| 30,001 - 50,000 | +3,000 |
| 50,000 | **UNSOLD** |

---

## Data Storage

✅ **Auto-Saves to Browser**
- Refreshes page? Data stays!
- Close browser? Data persists!

✅ **Export as JSON**
- Click Download icon
- File saved: `cricket-auction-2026-10-13.json`
- Share via email, WhatsApp, etc.

✅ **Import Previous Auction**
- Click Upload icon
- Select saved JSON file
- Resume from where you left!

---

## Troubleshooting

**"npm command not found"**
→ Install Node.js from nodejs.org

**"Need 28 players"**
→ Add more players to the list

**"Need at least 4 female associates"**
→ Add 👩 or (F) suffix to female players

**App won't start**
→ Run: `npm install` again
→ Run: `npm start` again

**Data disappeared**
→ Check browser's Private/Incognito mode
→ Use regular browsing mode
→ Check localStorage isn't disabled

---

## Browser Requirements

✅ Chrome 90+
✅ Firefox 88+
✅ Safari 14+
✅ Edge 90+

---

## Optional: Build for Production

```bash
# Create optimized version
npm run build

# Output in 'build' folder - ready to deploy!
```

---

## Next Steps

1. ✅ Get app running
2. ✅ Add all 32 players
3. ✅ Start auction
4. ✅ Have fun! 🏏
5. ✅ Export results

---

**Questions?** Check SETUP_GUIDE.md for detailed info.

**Ready?** Let's auction! 🎉
