self.addEventListener('push', (event) =>
  event.waitUntil(self.registration.showNotification('HoloVault', { body: 'Nouvelle activité dans tes alertes.', tag: 'holovault' })),
);
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/collection'));
});
