<?php

namespace App\Payments;

use App\Models\SchoolFeeMobileTransaction;

interface SchoolFeeGatewayInterface
{
    public function initiate(SchoolFeeMobileTransaction $transaction): string;
}
