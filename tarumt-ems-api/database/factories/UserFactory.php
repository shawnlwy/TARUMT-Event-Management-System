<?php
/**
 * Contributors: CHEE CHUUN MUN, TAN LI JUN, WEE JUN ZE
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): TAN LI JUN, CHEE CHUUN MUN, LIM WEI YANG, WEE JUN ZE, LIEW JE YI
 */


namespace Database\Factories;

use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    protected $model = User::class;

    public function definition(): array
    {
        return [
            'role_id' => Role::where('name', 'member')
                ->firstOrFail()->id,

            'university_id' => fake()->unique()
                ->bothify('WY########'),

            'full_name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'password' => Hash::make(Str::random(32)),
            'phone' => null,

            'faculty' => fake()->randomElement([
                'FOCS',
                'FAFB',
                'FOBE',
                'FCCI',
                'FSSH',
                'FOAS',
            ]),

            'status' => 'active',
            'remember_token' => Str::random(10),
        ];
    }

    public function organizer(): static
    {
        return $this->state(fn (array $attributes) => [
            'role_id' => Role::where('name', 'organizer')
                ->firstOrFail()->id,
        ]);
    }

    // --- Module 4 additions (tests and demo seeders) ---------------------

    /**
     * Give the user one of Module 1's roles by name: member, organizer or
     * admin. The roles must already be seeded (RoleSeeder).
     */
    public function role(string $roleName): static
    {
        return $this->state(fn (array $attributes) => [
            'role_id' => Role::where('name', $roleName)
                ->firstOrFail()->id,
        ]);
    }

    public function suspended(): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => 'suspended',
        ]);
    }
}
