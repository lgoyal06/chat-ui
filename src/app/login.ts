import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css'
})
export class Login {
  private auth = inject(AuthService);

  username = '';
  password = '';
  error = signal<string | null>(null);

  submit(): void {
    if (!this.auth.login(this.username, this.password)) {
      this.error.set('Invalid username or password');
      this.password = '';
    }
  }
}
