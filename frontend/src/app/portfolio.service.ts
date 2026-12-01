import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ContactRequest, Portfolio } from './models';
import { environment } from '../environments/environment';

@Injectable({ providedIn: 'root' })
export class PortfolioService {
  private http = inject(HttpClient);
  private api = environment.apiUrl;

  portfolio(): Observable<Portfolio> {
    return this.http.get<Portfolio>(`${this.api}/api/portfolio`);
  }

  sendMessage(body: ContactRequest): Observable<{ status: string }> {
    return this.http.post<{ status: string }>(`${this.api}/api/contact`, body);
  }
}
