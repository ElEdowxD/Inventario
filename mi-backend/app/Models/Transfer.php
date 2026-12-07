<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Transfer extends Model
{
    protected $visible = [
        'id',
        'product_id',
        'from_branch_id',
        'to_branch_id',
        'quantity',
        'note',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'product_id' => 'integer',
            'from_branch_id' => 'integer',
            'to_branch_id' => 'integer',
            'quantity' => 'integer',
        ];
    }
}
