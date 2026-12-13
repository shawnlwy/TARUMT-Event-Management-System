<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Feature;

use App\Mail\RegistrationOtpMail;
use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class RegistrationOtpTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Tests use a dedicated in-memory SQLite database, never the team database.
        config([
            'database.default' => 'sqlite',
            'database.connections.sqlite.url' => null,
            'database.connections.sqlite.database' => ':memory:',
            'cache.default' => 'array',
            'app.key' => 'base64:'.base64_encode(random_bytes(32)),
            'hashing.bcrypt.rounds' => 4,
        ]);
        DB::purge('sqlite');
        Cache::store('array')->flush();
        (require database_path('migrations/0000_12_05_175329_create_roles_table.php'))->up();
        (require database_path('migrations/0001_01_01_000000_create_users_table.php'))->up();
        Role::create(['name' => 'member']);
        // Preserve Laravel's mail assertions while simulating a transport receipt.
        Mail::swap(new class(Mail::getFacadeRoot()) extends \Illuminate\Support\Testing\Fakes\MailFake {
            public function to($users)
            {
                return (new class($this) extends \Illuminate\Support\Testing\Fakes\PendingMailFake {
                    public function send(\Illuminate\Contracts\Mail\Mailable $mailable)
                    {
                        parent::send($mailable);

                        $receipt = \Mockery::mock(\Symfony\Component\Mailer\SentMessage::class);
                        $receipt->shouldReceive('getMessageId')->andReturn('registration-otp-test');

                        return new \Illuminate\Mail\SentMessage($receipt);
                    }
                })->to($users);
            }
        });
    }

    private function data(array $overrides = []): array
    {
        return array_replace([
            'university_id' => '001234',
            'full_name' => 'Test Student',
            'email' => 'test@example.com',
            'faculty' => 'FOCS',
            'password' => 'Campus@2026',
            'password_confirmation' => 'Campus@2026',
        ], $overrides);
    }

    private function start(array $overrides = []): array
    {
        $response = $this->postJson('/api/register', $this->data($overrides))->assertStatus(202);
        $mail = Mail::sent(RegistrationOtpMail::class)->last();
        $this->assertNotNull($mail);
        $this->assertMatchesRegularExpression('/^[0-9]{6}$/', $mail->otp);

        return [
            'email' => strtolower($this->data($overrides)['email']),
            'registration_id' => $response->json('registration_id'),
            'otp' => $mail->otp,
        ];
    }

    public function test_registration_requires_verification_and_creates_member_once(): void
    {
        $challenge = $this->start(['university_id' => '26wmr123456']);
        $this->assertDatabaseCount('users', 0);
        $this->postJson('/api/register/verify', $challenge)
            ->assertCreated()->assertJsonPath('user.role.name', 'member')
            ->assertJsonPath('user.university_id', '26WMR123456')
            ->assertJsonMissingPath('user.password');
        $this->assertDatabaseCount('users', 1);
        $this->assertTrue(Hash::check('Campus@2026', User::firstOrFail()->password));
        $this->postJson('/api/register/verify', $challenge)->assertStatus(422);
        $this->assertDatabaseCount('users', 1);
    }

    public function test_rejects_weak_password_invalid_id_and_privileged_role(): void
    {
        $this->postJson('/api/register', $this->data(['password' => 'password', 'password_confirmation' => 'password']))->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->postJson('/api/register', $this->data(['university_id' => 'A-123456']))->assertUnprocessable()->assertJsonValidationErrors('university_id');
        $this->postJson('/api/register', $this->data(['university_id' => '26WMR1234567']))->assertUnprocessable()->assertJsonValidationErrors('university_id');
        $this->postJson('/api/register', $this->data(['role_id' => 1]))->assertUnprocessable()->assertJsonValidationErrors('role_id');
        Mail::assertNothingSent();
        $this->assertDatabaseCount('users', 0);
    }

    public function test_resend_cooldown_and_previous_code_invalidation(): void
    {
        $challenge = $this->start();
        $this->postJson('/api/register/resend', $challenge)->assertStatus(429);
        $this->travel(61)->seconds();
        $this->postJson('/api/register/resend', $challenge)->assertOk();
        $this->postJson('/api/register/verify', $challenge)->assertStatus(422);
        $challenge['otp'] = Mail::sent(RegistrationOtpMail::class)->last()->otp;
        $this->postJson('/api/register/verify', $challenge)->assertCreated();
        $this->assertDatabaseHas('users', ['university_id' => '001234']);
    }

    public function test_five_wrong_codes_disable_challenge(): void
    {
        $challenge = $this->start();
        $wrong = array_replace($challenge, ['otp' => $challenge['otp'] === '000000' ? '111111' : '000000']);
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/register/verify', $wrong)->assertStatus(422);
        }
        $this->postJson('/api/register/verify', $challenge)->assertStatus(422);
        $this->assertDatabaseCount('users', 0);
    }

    public function test_expired_otp_and_other_challenge_are_rejected(): void
    {
        $challenge = $this->start();
        $this->postJson('/api/register/verify', array_replace($challenge, ['registration_id' => str_repeat('a', 64)]))->assertStatus(422);
        $this->travel(301)->seconds();
        $this->postJson('/api/register/verify', $challenge)->assertStatus(422);
        $this->assertDatabaseCount('users', 0);
    }

    public function test_duplicate_registration_is_rejected(): void
    {
        $challenge = $this->start();
        $this->postJson('/api/register/verify', $challenge)->assertCreated();
        $this->postJson('/api/register', $this->data())->assertUnprocessable()->assertJsonValidationErrors(['email', 'university_id']);
        $this->assertDatabaseCount('users', 1);
    }

    public function test_five_send_limit_is_enforced(): void
    {
        $challenge = $this->start();
        for ($i = 0; $i < 4; $i++) {
            $this->travel(61)->seconds();
            $this->postJson('/api/register/resend', $challenge)->assertOk();
        }
        $this->travel(61)->seconds();
        $this->postJson('/api/register/resend', $challenge)->assertStatus(429);
        Mail::assertSentCount(5);
        $this->assertDatabaseCount('users', 0);
    }
}
