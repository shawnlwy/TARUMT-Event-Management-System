<?php
/**
 * Contributors: LIM WEI YANG
 * Related Module Owners (inferred from scope): LIM WEI YANG
 */


namespace Database\Seeders;

use App\Models\Event;
use App\Models\Venue;
use App\Models\VenueBooking;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class VenueBookingDemoSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function () {
            $venues = Venue::query()->where('status', 'active')->where('is_bookable', true)
                ->orderBy('venue_id')->limit(3)->get();

            if ($venues->isEmpty()) {
                throw new \RuntimeException('Create at least one active, bookable venue before running the demo seeder.');
            }

            $role = DB::table('roles')->where('name', 'organizer')->value('id')
                ?? DB::table('roles')->insertGetId(['name' => 'organizer']);
            $category = DB::table('event_categories')->where('name', 'Venue booking demo')->value('id')
                ?? DB::table('event_categories')->insertGetId(['name' => 'Venue booking demo']);
            $organizer = DB::table('users')->where('email', 'venue-booking-demo@example.invalid')->value('id')
                ?? DB::table('users')->insertGetId([
                    'role_id' => $role,
                    'university_id' => 'VENUE-BOOKING-DEMO',
                    'email' => 'venue-booking-demo@example.invalid',
                    'full_name' => 'Venue Booking Demo',
                    'password' => Hash::make(Str::random(40)),
                ]);

            $requester = $this->demoUser('member', 'Venue Demo Member');
            $approver = $this->demoUser('admin', 'Venue Demo Admin');
            $week = CarbonImmutable::now('Asia/Kuala_Lumpur')->startOfWeek(CarbonImmutable::MONDAY);
            $samples = [
                ['Campus welcome briefing', 0, 0, 9, 0, 90, 'approved'],
                ['Student leadership workshop', 0, 2, 14, 30, 120, 'pending'],
                ['Society planning session', 1, 3, 11, 0, 60, 'approved'],
                ['Project showcase rehearsal', 2, 4, 16, 30, 90, 'approved'],
            ];
            foreach ($samples as [$title, $venueIndex, $day, $hour, $minute, $duration, $status]) {
                $venue = $venues[$venueIndex % $venues->count()];
                $start = $week->addDays($day)->setTime($hour, $minute)->utc();
                $event = Event::firstOrCreate(
                    ['organizer_id' => $organizer, 'title' => '[Demo] '.$title],
                    [
                        'category_id' => $category,
                        'description' => 'Sample event for testing the venue booking timetable.',
                        'status' => 'approved',
                        'max_capacity' => $venue->max_capacity,
                    ],
                );
                VenueBooking::updateOrCreate(
                    ['event_id' => $event->id, 'remarks' => 'Sample booking for timetable testing.'],
                    [
                        'venue_id' => $venue->venue_id,
                        'start_datetime' => $start,
                        'end_datetime' => $start->addMinutes($duration),
                        'status' => $status,
                        'requested_by' => $requester,
                        'approved_by' => $status === 'approved' ? $approver : null,
                    ],
                );
            }
        });
    }

    private function demoUser(string $role, string $name): int
    {
        $roleId = DB::table('roles')->where('name', $role)->value('id')
            ?? DB::table('roles')->insertGetId(['name' => $role]);
        $email = "venue-demo-{$role}@example.invalid";

        return DB::table('users')->where('email', $email)->value('id')
            ?? DB::table('users')->insertGetId([
                'role_id' => $roleId,
                'university_id' => 'VENUE-DEMO-'.strtoupper($role),
                'email' => $email,
                'full_name' => $name,
                'password' => Hash::make(Str::random(40)),
            ]);
    }
}
