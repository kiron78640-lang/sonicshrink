if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/offline.js').catch(() => {
        console.warn('Offline cache unavailable');
    });
}
