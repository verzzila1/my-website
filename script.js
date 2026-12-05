document.addEventListener('DOMContentLoaded', () => {
  const tabs = document.querySelectorAll('.tab');
  const cards = document.querySelectorAll('.mod-card');
  const searchInput = document.getElementById('searchInput');
  const copyBtn = document.getElementById('copyAdbBtn');
  const adbCode = document.getElementById('adbCode');
  const toast = document.getElementById('toast');

  let activeFilter = 'all';

  function filterMods() {
    const query = searchInput.value.toLowerCase().trim();

    cards.forEach((card) => {
      const category = card.getAttribute('data-category');
      const text = card.innerText.toLowerCase();

      const matchesCategory = activeFilter === 'all' || category === activeFilter;
      const matchesSearch = text.includes(query);

      card.style.display = matchesCategory && matchesSearch ? 'flex' : 'none';
    });
  }

  // Category filter buttons
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      activeFilter = tab.getAttribute('data-filter');
      filterMods();
    });
  });

  // Live search input
  searchInput.addEventListener('input', filterMods);

  // Copy ADB commands button
  if (copyBtn && adbCode) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(adbCode.innerText);
        showToast('ADB commands copied!');
      } catch {
        showToast('Failed to copy.');
      }
    });
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => {
      toast.classList.remove('show');
    }, 2200);
  }
});