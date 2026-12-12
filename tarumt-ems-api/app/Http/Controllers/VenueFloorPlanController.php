<?php

namespace App\Http\Controllers;

use App\Models\Venue;
use App\Models\VenueFloorPlan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class VenueFloorPlanController extends Controller
{
    private const ICONS = [
        'entrance', 'exit', 'emergency-exit', 'stage', 'registration', 'information',
        'ticket', 'accessible', 'stairs', 'lift', 'restroom', 'first-aid', 'fire-extinguisher',
        'security', 'microphone', 'speaker', 'screen', 'camera', 'lights', 'power', 'wifi',
        'food', 'drinks', 'water', 'table', 'booth', 'parking', 'waste', 'recycling',
    ];

    public function show(int $venueId): JsonResponse
    {
        $venue = Venue::query()->select(['venue_id', 'no_of_seats', 'floor_plan_image', 'floor_plan_type'])->findOrFail($venueId);

        return response()->json([
            'plan' => VenueFloorPlan::find($venueId),
            'no_of_seats' => $venue->no_of_seats,
            'floor_plan_image' => $venue->floor_plan_image,
            'floor_plan_type' => $venue->floor_plan_type,
        ]);
    }

    public function organizerPreview(int $venueId): JsonResponse
    {
        $venue = Venue::query()->where('status', 'active')
            ->findOrFail($venueId, ['venue_id', 'floor_plan_type', 'floor_plan_image']);

        $image = match ($venue->floor_plan_type) {
            'drawn' => VenueFloorPlan::query()->whereKey($venueId)->value('preview_png'),
            'upload' => $venue->floor_plan_image,
            default => null,
        };

        return response()->json(['image' => $image]);
    }

    public function updateType(Request $request, int $venueId): JsonResponse
    {
        $data = $request->validate([
            'floor_plan_type' => ['present', 'nullable', Rule::in(['drawn', 'upload'])],
        ]);

        $venue = Venue::findOrFail($venueId);
        $venue->update($data);

        return response()->json([
            'floor_plan_type' => $venue->floor_plan_type,
            'updated_at' => $venue->updated_at?->toIso8601String(),
        ]);
    }

    public function uploadImage(Request $request, int $venueId): JsonResponse
    {
        $data = $request->validate([
            'image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048', 'dimensions:max_width=8192,max_height=8192'],
            'no_of_seats' => ['nullable', 'integer', 'min:0', 'max:4294967295'],
        ]);

        $image = $data['image'];
        $encoded = 'data:'.$image->getMimeType().';base64,'.base64_encode($image->getContent());
        $venue = DB::transaction(function () use ($venueId, $data, $encoded) {
            $venue = Venue::query()->select(['venue_id', 'no_of_seats'])->lockForUpdate()->findOrFail($venueId);
            $venue->floor_plan_image = $encoded;
            if (isset($data['no_of_seats'])) {
                $venue->no_of_seats = $data['no_of_seats'];
            }
            $venue->save();

            return $venue;
        }, 3);

        return response()->json([
            'floor_plan_image' => $encoded,
            'no_of_seats' => $venue->no_of_seats,
        ]);
    }

    public function update(Request $request, int $venueId): JsonResponse
    {
        $data = self::validateDrawing($request->all());

        $result = DB::transaction(function () use ($venueId, $data) {
            $venue = Venue::query()->select(['venue_id', 'no_of_seats'])->lockForUpdate()->findOrFail($venueId);
            $plan = self::saveDrawing($venue, $data);

            return ['plan' => $plan, 'no_of_seats' => $venue->no_of_seats];
        }, 3);

        return response()->json($result);
    }

    public static function validateDrawing(array $payload): array
    {
        $data = Validator::make($payload, [
            'width' => ['sometimes', 'required', 'integer', 'between:180,1800'],
            'height' => ['sometimes', 'required', 'integer', 'between:180,1800'],
            'layout' => ['present', 'array', 'list', 'max:750'],
            'layout.*' => ['required', 'array:type,x,y,x2,y2,size,text,color,symbol,fontSize,textWidth,bold,italic'],
            'layout.*.type' => ['required', 'in:seat,line,text,circle,square,triangle,diamond,hexagon,trapezoid,arrow-right,arrow-left,arrow-up,arrow-down,icon'],
            'layout.*.symbol' => ['required_if:layout.*.type,icon', Rule::in(self::ICONS)],
            'layout.*.x' => ['required', 'numeric', 'between:0,1800'],
            'layout.*.y' => ['required', 'numeric', 'between:0,1800'],
            'layout.*.color' => ['required', 'regex:/^#[0-9a-fA-F]{6}$/D'],
            'layout.*.x2' => ['required_if:layout.*.type,line', 'numeric', 'between:0,1800'],
            'layout.*.y2' => ['required_if:layout.*.type,line', 'numeric', 'between:0,1800'],
            'layout.*.size' => ['required_if:layout.*.type,seat,circle,square,triangle,diamond,hexagon,trapezoid,arrow-right,arrow-left,arrow-up,arrow-down,icon', 'numeric', 'between:10,1800'],
            'layout.*.text' => ['required_if:layout.*.type,text', 'string', 'max:100'],
            'layout.*.fontSize' => ['sometimes', 'required', 'numeric', 'between:10,1800'],
            'layout.*.textWidth' => ['sometimes', 'required', 'numeric', 'between:10,1800'],
            'layout.*.bold' => ['sometimes', 'boolean'],
            'layout.*.italic' => ['sometimes', 'boolean'],
            'preview_png' => ['required', 'string', 'max:4000000'],
        ])->validate();

        $prefix = 'data:image/png;base64,';
        $bytes = str_starts_with($data['preview_png'], $prefix)
            ? base64_decode(substr($data['preview_png'], strlen($prefix)), true)
            : false;
        $image = $bytes === false || $bytes === '' ? false : @getimagesizefromstring($bytes);

        $legacyDefault = !isset($data['width'], $data['height'])
            && $image && $image[0] === 960 && $image[1] === 600;
        $data['width'] = (int) ($data['width'] ?? ($legacyDefault ? 960 : 1800));
        $data['height'] = (int) ($data['height'] ?? ($legacyDefault ? 600 : 1800));
        if (!$image || $image[0] !== $data['width'] || $image[1] !== $data['height'] || $image[2] !== IMAGETYPE_PNG) {
            throw ValidationException::withMessages(['preview_png' => 'The PNG preview must match the floor frame dimensions.']);
        }

        foreach ($data['layout'] as $index => $object) {
            $right = match ($object['type']) {
                'seat', 'circle', 'square', 'triangle', 'diamond', 'hexagon', 'trapezoid',
                'arrow-right', 'arrow-left', 'arrow-up', 'arrow-down', 'icon' => $object['x'] + $object['size'],
                'line' => max($object['x'], $object['x2']),
                'text' => $object['x'] + ($object['textWidth'] ?? 0),
                default => $object['x'],
            };
            $bottom = match ($object['type']) {
                'seat', 'circle', 'square', 'triangle', 'diamond', 'hexagon', 'trapezoid',
                'arrow-right', 'arrow-left', 'arrow-up', 'arrow-down', 'icon' => $object['y'] + $object['size'],
                'line' => max($object['y'], $object['y2']),
                'text' => $object['y'] + ($object['fontSize'] ?? 0),
                default => $object['y'],
            };
            if ($right > $data['width'] + 0.000001 || $bottom > $data['height'] + 0.000001) {
                throw ValidationException::withMessages(["layout.{$index}" => 'Each element must fit within the floor frame.']);
            }
        }

        return $data;
    }

    public static function saveDrawing(Venue $venue, array $data): VenueFloorPlan
    {
        $plan = VenueFloorPlan::firstOrNew(['venue_id' => $venue->getKey()]);
        foreach (['width', 'height'] as $axis) {
            if ($data[$axis] < 400 && $data[$axis] !== $plan->{$axis}) {
                throw ValidationException::withMessages([$axis => 'The minimum floor frame dimension is 400 px.']);
            }
        }

        $plan->fill($data)->save();
        $venue->no_of_seats = collect($data['layout'])->where('type', 'seat')->count();
        $venue->save();

        return $plan;
    }
}
