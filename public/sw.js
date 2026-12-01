self.addEventListener('push', (event) => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {
      title: 'TarlaPusula',
      body: event.data
        ? event.data.text()
        : 'Yeni bir tarla hatırlatman var.',
    };
  }

  event.waitUntil(
    self.registration.showNotification(
      data.title || 'TarlaPusula',
      {
        body:
          data.body ||
          'Planladığın tarla işleminin zamanı geldi.',
        tag: data.tag || 'tarlapusula-reminder',
        renotify: true,
        data: {
          url: data.url || '/',
          target: data.target || null,
          actionTarget: data.actionTarget || null,
          fieldId: data.fieldId || null,
          source: data.source || null,
          reportId: data.reportId || null,
          notificationId: data.notificationId || null,
          reminderId: data.reminderId || null,
        },
      },
    ),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl =
    event.notification?.data?.url || '/';
  const detail = event.notification?.data || {};

  event.waitUntil(
    clients
      .matchAll({
        type: 'window',
        includeUncontrolled: true,
      })
      .then((list) => {
        for (const client of list) {
          if ('focus' in client) {
            client.postMessage({ type: 'tp:notification-open', detail });
            return client.focus();
          }
        }

        const t = detail.target ? '?tp_open=' + encodeURIComponent(detail.target) +
          (detail.fieldId ? '&tp_field=' + encodeURIComponent(detail.fieldId) : '') : '';
        return clients.openWindow
          ? clients.openWindow(targetUrl + t)
          : undefined;
      }),
  );
});