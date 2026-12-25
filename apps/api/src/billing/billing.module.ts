import { Module } from '@nestjs/common';
import { AdminBillingChannelsController } from './admin-billing-channels.controller';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { MyFatoorahAdapter } from './gateways/myfatoorah.adapter';
import { PaymentGatewayRegistry } from './gateways/payment-gateway.registry';
import { PaymobEgyptAdapter } from './gateways/paymob-egypt.adapter';
import { TapPaymentsAdapter } from './gateways/tap-payments.adapter';
import { WebSandboxAdapter } from './gateways/web-sandbox.adapter';
import { DevSandboxIapVerifierProvider } from './iap/dev-sandbox-iap-verifier.provider';
import { IAP_VERIFIER_PROVIDER } from './iap/iap-verifier.interface';
import { ManualTransfersService } from './manual-transfers.service';
import { PaymentChannelsService } from './payment-channels.service';

@Module({
  controllers: [BillingController, AdminBillingChannelsController],
  providers: [
    BillingService,
    PaymentChannelsService,
    ManualTransfersService,
    MyFatoorahAdapter,
    TapPaymentsAdapter,
    PaymobEgyptAdapter,
    WebSandboxAdapter,
    PaymentGatewayRegistry,
    {
      provide: IAP_VERIFIER_PROVIDER,
      useClass: DevSandboxIapVerifierProvider,
    },
  ],
  exports: [
    BillingService,
    PaymentChannelsService,
    ManualTransfersService,
    PaymentGatewayRegistry,
  ],
})
export class BillingModule {}
