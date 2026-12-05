// App-wide setup (providers): router and the service worker (PWA).
import { ApplicationConfig, provideAppInitializer, provideZoneChangeDetection, isDevMode } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';

import { routes } from './app.routes';
import { provideServiceWorker } from '@angular/service-worker';
import { clearStaleCachesOnVersionChange } from './data/app-version';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    /* before any page reads a stored table, so an admin change made before the first joint opens isn't cleared */
    provideAppInitializer(clearStaleCachesOnVersionChange),
    provideRouter(routes),
    provideHttpClient(),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000'
    })
  ]
};
