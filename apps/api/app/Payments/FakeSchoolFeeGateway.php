<?php

namespace App\Payments;

use App\Models\SchoolFeeMobileTransaction;

class FakeSchoolFeeGateway implements SchoolFeeGatewayInterface
{
    public function initiate(SchoolFeeMobileTransaction $transaction): string
    {
        return 'FAKE-'.strtoupper($transaction->reference);
    }
}
