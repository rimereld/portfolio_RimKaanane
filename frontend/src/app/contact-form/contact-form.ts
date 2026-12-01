import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PortfolioService } from '../portfolio.service';

type Status = 'idle' | 'sending' | 'sent' | 'error';

@Component({
  selector: 'app-contact-form',
  imports: [ReactiveFormsModule],
  templateUrl: './contact-form.html',
  styleUrl: './contact-form.css',
})
export class ContactForm {
  email = input.required<string>();
  private api = inject(PortfolioService);
  private fb = inject(NonNullableFormBuilder);

  status = signal<Status>('idle');
  serverErrors = signal<Record<string, string>>({});

  form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    message: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(4000)]],
    website: [''],
  });

  error(field: 'name' | 'email' | 'message'): string | null {
    const c = this.form.controls[field];
    const server = this.serverErrors()[field];
    if (server) return server;
    if (!c.touched || c.valid) return null;
    if (c.hasError('required')) return { name: 'Please tell me your name.', email: 'I need an email to reply to.', message: 'The message is empty.' }[field];
    if (c.hasError('email')) return "That email doesn't look right.";
    if (c.hasError('minlength')) return 'Write at least 10 characters.';
    return 'Too long.';
  }

  submit() {
    this.serverErrors.set({});
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.status.set('sending');
    this.api.sendMessage(this.form.getRawValue()).subscribe({
      next: () => {
        this.status.set('sent');
        this.form.reset();
      },
      error: (e: HttpErrorResponse) => {
        if (e.status === 400 && e.error?.errors) {
          this.serverErrors.set(e.error.errors);
          this.status.set('idle');
        } else {
          this.status.set('error');
        }
      },
    });
  }
}
