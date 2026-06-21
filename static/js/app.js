// Global State
let releaseNotes = [];
let selectedNote = null;
let currentFilter = 'all';
let searchQuery = '';

// DOM Elements
const btnRefresh = document.getElementById('btn-refresh');
const searchInput = document.getElementById('search-input');
const clearSearch = document.getElementById('clear-search');
const filterTags = document.querySelectorAll('.filter-tag');
const feedSkeletons = document.getElementById('feed-skeletons');
const notesList = document.getElementById('notes-list');
const emptyState = document.getElementById('empty-state');

// Detail Panel DOM Elements
const detailWelcome = document.getElementById('detail-welcome');
const detailContent = document.getElementById('detail-content');
const detailDate = document.getElementById('detail-date');
const detailBadge = document.getElementById('detail-badge');
const detailSourceLink = document.getElementById('detail-source-link');
const detailHtmlBody = document.getElementById('detail-html-body');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCounter = document.getElementById('char-counter');
const progressCircle = document.getElementById('progress-circle');
const charWarningMsg = document.getElementById('char-warning-msg');
const btnTweet = document.getElementById('btn-tweet');
const btnResetTweet = document.getElementById('btn-reset-tweet');

// Progress ring setup (r=10)
const radius = 10;
const circumference = 2 * Math.PI * radius;
progressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
progressCircle.style.strokeDashoffset = circumference;

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
    
    btnRefresh.addEventListener('click', fetchReleaseNotes);
    
    searchInput.addEventListener('input', handleSearch);
    clearSearch.addEventListener('click', () => {
        searchInput.value = '';
        handleSearch();
    });
    
    filterTags.forEach(tag => {
        tag.addEventListener('click', () => {
            filterTags.forEach(t => t.classList.remove('active'));
            tag.classList.add('active');
            currentFilter = tag.dataset.filter;
            renderFeed();
        });
    });
    
    tweetTextarea.addEventListener('input', updateCharCounter);
    
    btnTweet.addEventListener('click', handleTweetSubmit);
    btnResetTweet.addEventListener('click', resetTweetText);
});

// Fetch Release Notes from API
async function fetchReleaseNotes() {
    try {
        setLoadingState(true);
        const response = await fetch('/api/release-notes');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        releaseNotes = data.notes || [];
        renderFeed();
    } catch (error) {
        console.error("Error fetching release notes:", error);
        alert("Failed to load release notes. Please try again.");
    } finally {
        setLoadingState(false);
    }
}

function setLoadingState(isLoading) {
    if (isLoading) {
        btnRefresh.classList.add('loading');
        btnRefresh.disabled = true;
        feedSkeletons.style.display = 'flex';
        notesList.style.display = 'none';
        emptyState.style.display = 'none';
    } else {
        btnRefresh.classList.remove('loading');
        btnRefresh.disabled = false;
        feedSkeletons.style.display = 'none';
        notesList.style.display = 'flex';
    }
}

// Render the Feed List
function renderFeed() {
    notesList.innerHTML = '';
    
    const filteredNotes = releaseNotes.filter(note => {
        // Filter by Tag Type
        const matchesFilter = currentFilter === 'all' || 
            note.type.toLowerCase() === currentFilter.toLowerCase();
            
        // Filter by Search Query
        const matchesSearch = searchQuery === '' || 
            note.text.toLowerCase().includes(searchQuery) ||
            note.date.toLowerCase().includes(searchQuery) ||
            note.type.toLowerCase().includes(searchQuery);
            
        return matchesFilter && matchesSearch;
    });
    
    if (filteredNotes.length === 0) {
        emptyState.style.display = 'flex';
        notesList.style.display = 'none';
        return;
    }
    
    emptyState.style.display = 'none';
    notesList.style.display = 'flex';
    
    filteredNotes.forEach(note => {
        const card = document.createElement('div');
        card.className = `note-card ${selectedNote && selectedNote.id === note.id ? 'selected' : ''}`;
        card.dataset.id = note.id;
        
        const typeClass = `badge-${note.type.toLowerCase()}`;
        
        card.innerHTML = `
            <div class="note-card-meta">
                <span class="note-card-date">${note.date}</span>
                <span class="badge-tag ${typeClass}">${note.type}</span>
            </div>
            <div class="note-card-excerpt">${escapeHtml(note.text)}</div>
        `;
        
        card.addEventListener('click', () => selectNote(note));
        notesList.appendChild(card);
    });
}

// Select Note & Show details
function selectNote(note) {
    selectedNote = note;
    
    // Highlight selected card
    document.querySelectorAll('.note-card').forEach(card => {
        if (card.dataset.id === note.id) {
            card.classList.add('selected');
        } else {
            card.classList.remove('selected');
        }
    });
    
    // Fill Detail View
    detailWelcome.style.display = 'none';
    detailContent.style.display = 'flex';
    
    detailDate.textContent = note.date;
    detailBadge.className = `badge-tag badge-${note.type.toLowerCase()}`;
    detailBadge.textContent = note.type;
    
    if (note.link) {
        detailSourceLink.href = note.link;
        detailSourceLink.style.display = 'flex';
    } else {
        detailSourceLink.style.display = 'none';
    }
    
    detailHtmlBody.innerHTML = note.html;
    
    // Initialize Tweet Composer text
    resetTweetText();
    
    // Scroll to detail on small screens
    if (window.innerWidth <= 900) {
        detailContent.scrollIntoView({ behavior: 'smooth' });
    }
}

// Generate Default Tweet text fitting within 280-char limits
function generateDefaultTweet(note) {
    const header = `BigQuery Update (${note.date}) - [${note.type}]:\n`;
    const hashtag = `\n\n#BigQuery #GCP`;
    const link = note.link ? `\n${note.link}` : '';
    
    // Available space for the actual content text
    const reservedLen = header.length + hashtag.length + link.length;
    const maxContentLen = 280 - reservedLen;
    
    let contentText = note.text;
    if (contentText.length > maxContentLen) {
        // -3 for ellipsis
        contentText = contentText.substring(0, maxContentLen - 3) + '...';
    }
    
    return `${header}${contentText}${link}${hashtag}`;
}

function resetTweetText() {
    if (!selectedNote) return;
    tweetTextarea.value = generateDefaultTweet(selectedNote);
    updateCharCounter();
}

// Update Character Counter & Progress ring
function updateCharCounter() {
    const text = tweetTextarea.value;
    const count = text.length;
    const remaining = 280 - count;
    
    charCounter.textContent = remaining;
    
    // Progress calculation
    const progress = Math.min(count / 280, 1);
    const offset = circumference - (progress * circumference);
    progressCircle.style.strokeDashoffset = offset;
    
    // Warning styling
    if (remaining < 0) {
        progressCircle.style.stroke = '#ef4444'; // Red
        charCounter.style.color = '#ef4444';
        charWarningMsg.style.display = 'block';
        btnTweet.disabled = true;
        btnTweet.style.opacity = '0.5';
        btnTweet.style.cursor = 'not-allowed';
    } else {
        charWarningMsg.style.display = 'none';
        btnTweet.disabled = false;
        btnTweet.style.opacity = '1';
        btnTweet.style.cursor = 'pointer';
        
        if (remaining <= 20) {
            progressCircle.style.stroke = '#f59e0b'; // Amber warning
            charCounter.style.color = '#f59e0b';
        } else {
            progressCircle.style.stroke = '#10b981'; // Emerald OK
            charCounter.style.color = 'var(--text-secondary)';
        }
    }
}

// Tweet Share Action
function handleTweetSubmit() {
    const text = tweetTextarea.value;
    if (text.length > 280) {
        alert("Your tweet exceeds the 280 character limit.");
        return;
    }
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(twitterUrl, '_blank', 'width=550,height=420');
}

// Search filtering
function handleSearch() {
    searchQuery = searchInput.value.toLowerCase().trim();
    if (searchQuery) {
        clearSearch.style.display = 'block';
    } else {
        clearSearch.style.display = 'none';
    }
    renderFeed();
}

// Helper to escape HTML characters
function escapeHtml(text) {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}
