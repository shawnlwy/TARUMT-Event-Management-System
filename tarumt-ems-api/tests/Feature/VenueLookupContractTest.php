<?php
/**
 * Contributors: LIM WEI YANG
 */


namespace Tests\Feature;

use App\Models\Event;
use App\Models\Venue;
use App\Models\VenueBooking;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class VenueLookupContractTest extends TestCase
{
    use RefreshDatabase;

    public function test_venue_lookup_returns_the_ifa_envelope(): void
    {
        $key = Str::random(40);
        config(['integration.venue_service.key' => $key]);

        $event = Event::factory()->create();
        $venue = Venue::create(['venue_name' => 'Test Hall', 'venue_type' => 'Hall', 'max_capacity' => 120]);
        VenueBooking::create([
            'event_id' => $event->id,
            'venue_id' => $venue->venue_id,
            'requested_by' => $event->organizer_id,
            'status' => 'approved',
            'start_datetime' => now()->addHour(),
            'end_datetime' => now()->addHours(2),
        ]);

        $url = "/api/integration/v1/events/{$event->id}/venue";
        $id = (string) Str::uuid();
        $headers = ['X-Service-Key' => $key, 'X-Request-ID' => $id];
        $response = $this->getJson($url, $headers)
            ->assertOk()
            ->assertHeader('X-Request-ID', $id)
            ->assertJsonPath('status', 'S')
            ->assertJsonPath('requestID', $id)
            ->assertJsonPath('venue.capacity', 120);
        $this->assertMatchesRegularExpression('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $response->json('timeStamp'));

        $this->getJson($url, ['X-Service-Key' => $key])
            ->assertUnprocessable()
            ->assertJsonPath('status', 'F')
            ->assertJsonStructure(['requestID', 'timeStamp', 'message']);

        $this->getJson($url, ['X-Request-ID' => $id])
            ->assertUnauthorized()
            ->assertJsonPath('requestID', $id)
            ->assertJsonPath('status', 'F')
            ->assertJsonStructure(['timeStamp', 'message']);

        $this->getJson('/api/integration/v1/events/999999999/venue', $headers)
            ->assertNotFound()
            ->assertJsonPath('requestID', $id)
            ->assertJsonPath('status', 'F')
            ->assertJsonStructure(['timeStamp', 'message']);
    }
}
