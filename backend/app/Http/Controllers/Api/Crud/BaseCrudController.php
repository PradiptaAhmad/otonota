<?php

namespace App\Http\Controllers\Api\Crud;

use App\Http\Controllers\Controller;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

abstract class BaseCrudController extends Controller
{
    /**
     * @var class-string<Model>
     */
    protected string $modelClass;

    /**
     * Enum columns and their allowed values, e.g. ['status' => ['OPEN', 'APPROVED']].
     *
     * @var array<string, list<string>>
     */
    protected array $enumFilters = [];

    /**
     * Exact-match filterable columns (FKs, booleans, codes, etc.).
     *
     * @var list<string>
     */
    protected array $filterableColumns = [];

    /**
     * Text columns searched when ?q= or ?search= is provided.
     *
     * @var list<string>
     */
    protected array $searchableColumns = [];

    /**
     * Relations to eager-load on index/show if requested via ?with=.
     *
     * @var list<string>
     */
    protected array $allowedRelations = [];

    /**
     * Validation rules for POST (create).
     *
     * @return array<string, mixed>
     */
    abstract protected function storeRules(): array;

    /**
     * Validation rules for PUT/PATCH (update).
     *
     * @return array<string, mixed>
     */
    abstract protected function updateRules(int|string $id): array;

    /**
     * Columns allowed for ?order_by=.
     *
     * @return list<string>
     */
    protected function sortableColumns(): array
    {
        /** @var Model $instance */
        $instance = new $this->modelClass;

        return array_values(array_unique(array_merge(
            ['id', 'created_at', 'updated_at'],
            $instance->getFillable(),
        )));
    }

    public function index(Request $request): JsonResponse
    {
        /** @var Builder $query */
        $query = ($this->modelClass)::query();

        // Optional eager-loading: ?with=store,supplier
        if ($request->filled('with') && ! empty($this->allowedRelations)) {
            $requested = array_filter(array_map('trim', explode(',', (string) $request->input('with'))));
            $valid = array_values(array_intersect($requested, $this->allowedRelations));
            if (! empty($valid)) {
                $query->with($valid);
            }
        }

        // Enum filters (supports comma-separated values, e.g. ?status=OPEN,APPROVED)
        foreach ($this->enumFilters as $column => $allowedValues) {
            if ($request->filled($column)) {
                $values = array_values(array_filter(array_map('trim', explode(',', (string) $request->input($column)))));
                $invalid = array_diff($values, $allowedValues);
                if (! empty($invalid)) {
                    return response()->json([
                        'message' => "Invalid filter value for {$column}.",
                        'allowed_values' => $allowedValues,
                    ], 422);
                }
                $query->whereIn($column, $values);
            }
        }

        // Exact-match filters (FKs, booleans, etc.)
        foreach ($this->filterableColumns as $column) {
            if ($request->has($column) && $request->input($column) !== '' && $request->input($column) !== null) {
                $value = $request->input($column);
                if ($value === 'true' || $value === 'false') {
                    $value = $value === 'true';
                }
                $query->where($column, $value);
            }
        }

        // Keyword search (?q= or ?search=)
        $searchTerm = $request->input('q', $request->input('search'));
        if (is_string($searchTerm) && trim($searchTerm) !== '' && ! empty($this->searchableColumns)) {
            $term = '%' . mb_strtolower(trim($searchTerm)) . '%';
            $query->where(function (Builder $sub) use ($term) {
                foreach ($this->searchableColumns as $col) {
                    $sub->orWhereRaw("LOWER(CAST({$col} AS TEXT)) LIKE ?", [$term]);
                }
            });
        }

        // Sorting (?order_by=column&order_dir=asc|desc)
        $orderBy = (string) $request->input('order_by', $request->input('sort_by', 'id'));
        $orderDir = strtolower((string) $request->input('order_dir', $request->input('sort_dir', 'asc')));

        $sortable = $this->sortableColumns();
        if (! in_array($orderBy, $sortable, true)) {
            return response()->json([
                'message' => "Invalid order_by column: {$orderBy}.",
                'sortable_columns' => $sortable,
            ], 422);
        }

        if (! in_array($orderDir, ['asc', 'desc'], true)) {
            return response()->json([
                'message' => "Invalid order_dir: {$orderDir}. Use 'asc' or 'desc'.",
            ], 422);
        }

        $query->orderBy($orderBy, $orderDir);

        // Select all (?select_all=true|1 or ?all=true|1 or ?per_page=all)
        $selectAll = filter_var($request->input('select_all', $request->input('all', false)), FILTER_VALIDATE_BOOLEAN)
            || strtolower((string) $request->input('per_page', '')) === 'all';

        if ($selectAll) {
            $items = $query->get();

            return response()->json([
                'data' => $items,
                'meta' => [
                    'total' => $items->count(),
                    'select_all' => true,
                    'order_by' => $orderBy,
                    'order_dir' => $orderDir,
                ],
            ]);
        }

        $perPage = max(1, min(100, (int) $request->input('per_page', 15)));
        $paginated = $query->paginate($perPage)->appends($request->query());

        return response()->json($paginated);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate($this->storeRules());
        $record = ($this->modelClass)::create($this->beforeSave($validated));

        return response()->json(['data' => $record], 201);
    }

    public function show(int|string $id): JsonResponse
    {
        $record = ($this->modelClass)::find($id);
        if (! $record) {
            return response()->json(['message' => 'Resource not found.'], 404);
        }

        return response()->json(['data' => $record]);
    }

    public function update(Request $request, int|string $id): JsonResponse
    {
        $record = ($this->modelClass)::find($id);
        if (! $record) {
            return response()->json(['message' => 'Resource not found.'], 404);
        }

        $validated = $request->validate($this->updateRules($id));
        $record->update($this->beforeSave($validated, $record));

        return response()->json(['data' => $record->fresh()]);
    }

    public function destroy(int|string $id): JsonResponse
    {
        $record = ($this->modelClass)::find($id);
        if (! $record) {
            return response()->json(['message' => 'Resource not found.'], 404);
        }

        $record->delete();

        return response()->json(['message' => 'Deleted successfully.']);
    }

    /**
     * Hook for subclasses to transform validated payload before saving.
     *
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    protected function beforeSave(array $data, ?Model $existing = null): array
    {
        return $data;
    }
}
