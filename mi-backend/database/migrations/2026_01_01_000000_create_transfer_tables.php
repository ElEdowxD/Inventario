<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('subsidiaries', function (Blueprint $table) {
            $table->id();
            $table->string('name');
        });

        Schema::create('branches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('subsidiary_id')->constrained();
            $table->string('name');
        });

        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('subsidiary_id')->constrained();
            $table->string('sku')->unique();
            $table->string('name');
            $table->boolean('is_serialized')->default(false);
        });

        Schema::create('branch_stock', function (Blueprint $table) {
            $table->foreignId('branch_id')->constrained();
            $table->foreignId('product_id')->constrained();
            $table->unsignedInteger('quantity');
            $table->primary(['branch_id', 'product_id']);
        });

        Schema::create('branch_user', function (Blueprint $table) {
            $table->foreignId('branch_id')->constrained();
            $table->foreignId('user_id')->constrained();
            $table->primary(['branch_id', 'user_id']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->boolean('can_transfer_stock')->default(false);
        });

    }

    public function down(): void
    {
        Schema::dropIfExists('branch_user');
        Schema::dropIfExists('branch_stock');
        Schema::dropIfExists('products');
        Schema::dropIfExists('branches');
        Schema::dropIfExists('subsidiaries');

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('can_transfer_stock');
        });
    }
};
