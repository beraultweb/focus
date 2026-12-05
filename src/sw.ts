/// <reference lib="webworker" />
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { notificationFromPush, openFromNotification } from './push/swHandlers';

declare const self: ServiceWorkerGlobalScope;

// The whole app (HTML, JS, CSS, fonts, icons) is cached at install: it opens offline.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Any in-app URL opens the cached app shell.
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

// A new version takes over as soon as it is installed (registerType: 'autoUpdate').
self.addEventListener('install', () => void self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// A reminder from send-reminders: show it. A new step replaces the previous one (same tag).
self.addEventListener('push', (event) => {
  const { title, options } = notificationFromPush(event.data?.text());
  event.waitUntil(self.registration.showNotification(title, options));
});

// A tap opens the app on the task (iOS shows no action buttons for web apps).
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data as { url?: string } | null)?.url ?? '/';
  event.waitUntil(openFromNotification(self.clients, url));
});
