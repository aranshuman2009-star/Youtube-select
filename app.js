
"use strict";

/* =========================================
   YOUTUBE SELECT V3.0
   Global approved-channel search
   Description keyword search
   Channel pagination
========================================= */

const $ = s => document.querySelector(s);

const API = "https://www.googleapis.com/youtube/v3";

const state = {
  key: localStorage.getItem("ys_key") || "",
  channels: JSON.parse(localStorage.getItem("ys_channels") || "[]"),
  items: [],
  tab: "videos",
  query: "",
  scope: "all",
  pageTokens: {},
  loading: false,
  searched: false
};

/* ---------- STORAGE ---------- */

function save() {
  localStorage.setItem("ys_key", state.key);
  localStorage.setItem("ys_channels", JSON.stringify(state.channels));
}

function esc(value) {
  return String(value || "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

/* ---------- NOTIFICATIONS ---------- */

function notice(message) {
  const el = $("#setupNotice");
  el.textContent = message;
  el.classList.remove("hidden");
}

function clearNotice() {
  $("#setupNotice").classList.add("hidden");
}

function showLoading(message) {
  $("#content").innerHTML =
    `<div class="empty">${esc(message)}</div>`;
}

function showError(error) {
  console.error(error);

  const reason = error?.error?.errors?.[0]?.reason;
  const message = error?.error?.message || error.message || "Unknown error";

  if (reason === "quotaExceeded") {
    notice("YouTube API quota exceeded. Try again after the quota resets.");
  } else if (reason === "keyInvalid") {
    notice("Invalid API key. Check Settings.");
  } else if (reason === "accessNotConfigured") {
    notice("Enable YouTube Data API v3 in Google Cloud.");
  } else {
    notice(message);
  }
}

/* ---------- YOUTUBE API ---------- */

async function api(endpoint, params = {}) {
  if (!state.key) {
    throw new Error("Add your API key in Settings.");
  }

  const url = new URL(API + "/" + endpoint);

  Object.entries({ ...params, key: state.key }).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") {
      url.searchParams.set(k, v);
    }
  });

  const response = await fetch(url);
  const data = await response.json();

  if (!response.ok) throw data;

  return data;
}

/* ---------- CHANNEL RESOLUTION ---------- */

function getChannelId(value) {
  const match = value.match(/UC[a-zA-Z0-9_-]{22}/);
  return match ? match[0] : null;
}

async function resolveChannel(value) {
  value = value.trim();

  if (!value) throw new Error("Enter a channel name or URL.");

  const id = getChannelId(value);
  let data;

  if (id) {
    data = await api("channels", {
      part: "snippet",
      id
    });
  } else if (/@[\w.-]+/.test(value)) {
    const handle = value.match(/@[\w.-]+/)[0];

    data = await api("channels", {
      part: "snippet",
      forHandle: handle
    });
  } else {
    data = await api("search", {
      part: "snippet",
      type: "channel",
      q: value,
      maxResults: 5
    });

    const matches = data.items || [];

    if (!matches.length) {
      throw new Error("Channel not found.");
    }

    if (matches.length > 1) {
      renderChannelChoices(matches);
      return null;
    }

    return makeChannel(matches[0]);
  }

  if (!data.items?.length) {
    throw new Error("Channel not found.");
  }

  return makeChannel(data.items[0]);
}

function makeChannel(item) {
  return {
    id: item.id.channelId || item.id,
    title: item.snippet.title,
    thumbnail: item.snippet.thumbnails?.default?.url || ""
  };
}

function renderChannelChoices(matches) {
  $("#content").innerHTML = `
    <h3>Choose the correct channel</h3>
    ${matches.map(item => `
      <button class="channelChoice"
        data-id="${esc(item.id.channelId)}"
        data-title="${esc(item.snippet.title)}"
        data-image="${esc(item.snippet.thumbnails?.default?.url || "")}">
        ${esc(item.snippet.title)}
      </button>
    `).join("")}
  `;

  document.querySelectorAll(".channelChoice").forEach(button => {
    button.addEventListener("click", () => {
      addChannel({
        id: button.dataset.id,
        title: button.dataset.title,
        thumbnail: button.dataset.image
      });
    });
  });
}

/* ---------- APPROVED CHANNELS ---------- */

function addChannel(channel) {
  if (!channel) return;

  if (state.channels.some(c => c.id === channel.id)) {
    notice("This channel is already approved.");
    return;
  }

  state.channels.push(channel);
  save();
  updateScopeOptions();

  notice("Channel approved successfully.");
  renderChannels();
}

function removeChannel(id) {
  state.channels = state.channels.filter(c => c.id !== id);
  save();

  if (state.scope === id) state.scope = "all";

  resetSearch();
  updateScopeOptions();
  renderChannels();
}

function updateScopeOptions() {
  const select = $("#channelScope");
  const previous = state.scope;

  select.innerHTML = `
    <option value="all">All approved channels</option>
    ${state.channels.map(c => `
      <option value="${esc(c.id)}">${esc(c.title)}</option>
    `).join("")}
  `;

  if (
    previous !== "all" &&
    state.channels.some(c => c.id === previous)
  ) {
    select.value = previous;
  } else {
    select.value = "all";
    state.scope = "all";
  }
}

/* ---------- SEARCH STATE ---------- */

function resetSearch() {
  state.items = [];
  state.pageTokens = {};
  state.searched = false;
}

function getSelectedChannels() {
  if (state.scope === "all") return state.channels;

  return state.channels.filter(c => c.id === state.scope);
}

function searchParameters(channel, pageToken) {
  const params = {
    part: "snippet",
    channelId: channel.id,
    type: "video",
    maxResults: 50,
    order: state.query ? "relevance" : "date"
  };

  if (state.query) params.q = state.query;
  if (pageToken) params.pageToken = pageToken;

  if (state.tab === "live") {
    params.eventType = "live";
  }

  return params;
}

/* ---------- VIDEO DETAILS ---------- */

function durationSeconds(duration = "") {
  const match = duration.match(
    /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/
  );

  if (!match) return 0;

  return Number(match[1] || 0) * 3600 +
    Number(match[2] || 0) * 60 +
    Number(match[3] || 0);
}

async function fetchDetails(ids) {
  if (!ids.length) return [];

  const data = await api("videos", {
    part: "snippet,contentDetails,liveStreamingDetails",
    id: ids.join(",")
  });

  return data.items || [];
}

function keywordMatch(video, query) {
  if (!query) return true;

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);

  const searchable = [
    video.title,
    video.description,
    video.channelTitle
  ].join(" ").toLowerCase();

  return words.every(word => searchable.includes(word));
}

/* ---------- FETCH ALL APPROVED CHANNELS ---------- */

async function loadFeed(loadMore = false) {
  if (state.loading) return;

  if (!state.key) {
    notice("Add your YouTube API key in Settings.");
    return;
  }

  const channels = getSelectedChannels();

  if (!channels.length) {
    notice("Approve at least one channel first.");
    return;
  }

  state.loading = true;
  clearNotice();

  if (!loadMore) {
    resetSearch();
    showLoading("Searching all approved channels...");
  } else {
    $("#loadMore").textContent = "Loading...";
    $("#loadMore").disabled = true;
  }

  try {
    const responses = await Promise.all(
      channels.map(async channel => {
        const token = state.pageTokens[channel.id] || "";

        if (loadMore && !token) {
          return { channel, items: [], nextPageToken: null };
        }

        const result = await api(
          "search",
          searchParameters(channel, token)
        );

        state.pageTokens[channel.id] =
          result.nextPageToken || null;

        return {
          channel,
          items: result.items || []
        };
      })
    );

    const rawVideos = [];

    responses.forEach(result => {
      result.items.forEach(item => {
        if (
          item.id?.videoId &&
          state.channels.some(c => c.id === item.snippet.channelId)
        ) {
          rawVideos.push(item);
        }
      });
    });

    const unique = new Map();

    rawVideos.forEach(item => {
      unique.set(item.id.videoId, item);
    });

    const raw = [...unique.values()];

    const details = await fetchDetails(
      raw.map(item => item.id.videoId)
    );

    const detailMap = new Map(details.map(d => [d.id, d]));

    const newVideos = raw.map(item => {
      const id = item.id.videoId;
      const detail = detailMap.get(id);

      return {
        id,
        title: detail?.snippet?.title || item.snippet.title,
        description: detail?.snippet?.description || item.snippet.description || "",
        channelId: item.snippet.channelId,
        channelTitle: item.snippet.channelTitle,
        thumbnail:
          detail?.snippet?.thumbnails?.high?.url ||
          item.snippet.thumbnails?.high?.url ||
          item.snippet.thumbnails?.medium?.url ||
          item.snippet.thumbnails?.default?.url || "",
        duration: detail?.contentDetails?.duration || "",
        seconds: durationSeconds(detail?.contentDetails?.duration),
        live: item.snippet.liveBroadcastContent === "live",
        publishedAt: item.snippet.publishedAt,
        url: "https://www.youtube.com/watch?v=" + id
      };
    });

    // Recheck the allowlist before displaying anything.
    const approved = newVideos.filter(video =>
      state.channels.some(c => c.id === video.channelId)
    );

    const filtered = approved.filter(video => {
      if (state.tab === "live" && !video.live) return false;
      if (state.tab === "videos" && video.live) return false;

      if (state.tab === "shorts") {
        if (video.live || video.seconds <= 0 || video.seconds > 180) {
          return false;
        }
      }

      return keywordMatch(video, state.query);
    });

    const existing = new Set(state.items.map(v => v.id));

    filtered.forEach(video => {
      if (!existing.has(video.id)) {
        state.items.push(video);
      }
    });

    state.searched = true;
    renderVideos();

  } catch (error) {
    showError(error);
    if (!state.items.length) {
      $("#content").innerHTML =
        '<div class="empty">Search failed. Check your API key and connection.</div>';
    }
  } finally {
    state.loading = false;
    $("#loadMore").disabled = false;
    $("#loadMore").textContent = "Load More";
    updateLoadMore();
  }
}

function updateLoadMore() {
  const channels = getSelectedChannels();

  const hasMore = channels.some(
    channel => state.pageTokens[channel.id]
  );

  $("#loadMore").classList.toggle(
    "hidden",
    !hasMore || state.tab === "channels"
  );
}

/* ---------- VIDEO DISPLAY ---------- */

function renderVideos() {
  const content = $("#content");

  if (!state.items.length) {
    content.innerHTML = `
      <div class="empty">
        <h3>No videos found</h3>
        <p>
          Try fewer keywords or another approved channel.
          Some videos may not be publicly searchable.
        </p>
      </div>
    `;
    return;
  }

  content.innerHTML = `
    <div class="videoGrid">
      ${state.items.map(video => `
        <article class="videoCard" data-id="${esc(video.id)}">
          <img src="${esc(video.thumbnail)}"
            alt="" loading="lazy">
          <div class="videoInfo">
            <b>${esc(video.title)}</b>
            <small>${esc(video.channelTitle)}</small>
            <small>
              ${video.live ? "🔴 LIVE" : esc(video.publishedAt.slice(0, 10))}
            </small>
          </div>
        </article>
      `).join("")}
    </div>
  `;

  content.querySelectorAll(".videoCard").forEach(card => {
    card.addEventListener("click", () => {
      playVideo(card.dataset.id);
    });
  });
}

/* ---------- CHANNEL LIBRARY ---------- */

function renderChannels() {
  $("#content").innerHTML = `
    <div class="channelManager">
      <h3>Your approved channels</h3>
      <p class="hint">
        Approve channels to include their content in your feed.
      </p>

      <form id="addChannelForm">
        <input id="channelInput"
          placeholder="Channel name, @handle or URL"
          required>
        <button class="primary" type="submit">+ Add channel</button>
      </form>

      <div class="channelList">
        ${state.channels.length
          ? state.channels.map(channel => `
            <div class="channelItem">
              <div>
                <b>${esc(channel.title)}</b>
                <small>${esc(channel.id)}</small>
              </div>
              <button class="removeChannel"
                data-id="${esc(channel.id)}">Remove</button>
              <button class="openChannel"
                data-id="${esc(channel.id)}">Browse</button>
            </div>
          `).join("")
          : '<div class="empty">No approved channels yet.</div>'
        }
      </div>
    </div>
  `;

  $("#addChannelForm").addEventListener("submit", async e => {
    e.preventDefault();

    const button = e.submitter;
    button.disabled = true;
    button.textContent = "Checking...";

    try {
      const channel = await resolveChannel($("#channelInput").value);
      if (channel) addChannel(channel);
    } catch (error) {
      showError(error);
    } finally {
      button.disabled = false;
      button.textContent = "+ Add channel";
    }
  });

  document.querySelectorAll(".removeChannel").forEach(button => {
    button.addEventListener("click", () => {
      removeChannel(button.dataset.id);
    });
  });

  document.querySelectorAll(".openChannel").forEach(button => {
    button.addEventListener("click", () => {
      $("#channelScope").value = button.dataset.id;
      state.scope = button.dataset.id;
      switchTab("videos");
    });
  });
}

/* ---------- PLAYER ---------- */

function playVideo(id) {
  const video = state.items.find(v => v.id === id);
  if (!video) return;

  $("#playingTitle").textContent = video.title;

  $("#player").src =
    "https://www.youtube-nocookie.com/embed/" +
    encodeURIComponent(id) +
    "?autoplay=1&rel=0";

  $("#playerModal").classList.remove("hidden");
}

function closePlayer() {
  $("#player").src = "";
  $("#playerModal").classList.add("hidden");
}

/* ---------- SETTINGS ---------- */

function openSettings() {
  $("#apiKey").value = state.key;
  $("#settingsModal").classList.remove("hidden");
}

function closeSettings() {
  $("#settingsModal").classList.add("hidden");
}

function saveSettings() {
  state.key = $("#apiKey").value.trim();
  save();
  closeSettings();
  notice("Settings saved.");
  resetSearch();
  loadFeed();
}

/* ---------- NAVIGATION ---------- */

function switchTab(tab) {
  state.tab = tab;

  document.querySelectorAll(".tab").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.tab === tab
    );
  });

  const isChannels = tab === "channels";

  $("#toolbar").classList.toggle("hidden", isChannels);
  $("#scopeBar").classList.toggle("hidden", isChannels);
  $("#loadMore").classList.add("hidden");

  if (isChannels) {
    renderChannels();
  } else {
    resetSearch();
    loadFeed();
  }
}

/* ---------- EVENTS ---------- */

document.querySelectorAll(".tab").forEach(button => {
  button.addEventListener("click", () => {
    switchTab(button.dataset.tab);
  });
});

$("#refresh").addEventListener("click", () => {
  state.query = $("#search").value.trim();
  resetSearch();
  loadFeed();
});

$("#search").addEventListener("keydown", e => {
  if (e.key === "Enter") {
    state.query = $("#search").value.trim();
    resetSearch();
    loadFeed();
  }
});

$("#channelScope").addEventListener("change", e => {
  state.scope = e.target.value;
  resetSearch();
  loadFeed();
});

$("#loadMore").addEventListener("click", () => {
  loadFeed(true);
});

$("#settingsBtn").addEventListener("click", openSettings);
$("#closeSettings").addEventListener("click", closeSettings);
$("#saveSettings").addEventListener("click", saveSettings);
$("#closePlayer").addEventListener("click", closePlayer);

/* ---------- STARTUP ---------- */

function init() {
  updateScopeOptions();

  if (!state.key) {
    notice("Welcome! Add your YouTube API key in Settings.");
  }

  switchTab("videos");
}

init();
