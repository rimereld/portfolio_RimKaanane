/**
 * apiUrl is empty when Spring Boot serves the Angular build (same origin) and in
 * `ng serve`, where proxy.conf.json forwards /api to localhost:8080.
 * Set it to your API's URL only if you host the front end separately.
 */
export const environment = {
  apiUrl: '',
};
