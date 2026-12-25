import { BadRequestException, Injectable } from '@nestjs/common';
import { CountryCode, PaymentProviderCode } from '@prisma/client';
import { MyFatoorahAdapter } from './myfatoorah.adapter';
import { PaymentGatewayAdapter } from './payment-gateway.interface';
import { PaymobEgyptAdapter } from './paymob-egypt.adapter';
import { TapPaymentsAdapter } from './tap-payments.adapter';
import { WebSandboxAdapter } from './web-sandbox.adapter';

@Injectable()
export class PaymentGatewayRegistry {
  private readonly adapters: Map<PaymentProviderCode, PaymentGatewayAdapter>;

  constructor(
    myFatoorah: MyFatoorahAdapter,
    tap: TapPaymentsAdapter,
    paymob: PaymobEgyptAdapter,
    sandbox: WebSandboxAdapter
  ) {
    this.adapters = new Map<PaymentProviderCode, PaymentGatewayAdapter>([
      [myFatoorah.providerCode, myFatoorah],
      [tap.providerCode, tap],
      [paymob.providerCode, paymob],
      [sandbox.providerCode, sandbox],
    ]);
  }

  getAdapter(provider: PaymentProviderCode): PaymentGatewayAdapter | null {
    return this.adapters.get(provider) ?? null;
  }

  resolveForGateway(
    provider: PaymentProviderCode,
    countryCode: CountryCode
  ): PaymentGatewayAdapter {
    const direct = this.adapters.get(provider);
    if (direct) {
      if (!direct.supportedCountries.includes(countryCode)) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'UNSUPPORTED_GATEWAY_COUNTRY',
          message: `Gateway provider "${provider}" is not supported in ${countryCode}.`,
        });
      }
      return direct;
    }

    // Regional fallbacks for secondary gateway labels (e.g. fawry -> paymob in EG, skipcash -> myfatoorah in QA)
    if (provider === PaymentProviderCode.fawry && countryCode === CountryCode.EG) {
      return this.adapters.get(PaymentProviderCode.paymob)!;
    }
    if (provider === PaymentProviderCode.skipcash && countryCode === CountryCode.QA) {
      return this.adapters.get(PaymentProviderCode.myfatoorah)!;
    }

    return this.adapters.get(PaymentProviderCode.web_sandbox)!;
  }

  resolveByProviderParam(providerParam: string): PaymentGatewayAdapter | null {
    const normalized = providerParam.trim().toLowerCase();
    if (normalized === 'myfatoorah' || normalized === 'qpay' || normalized === 'mada' || normalized === 'knet') {
      return this.adapters.get(PaymentProviderCode.myfatoorah) ?? null;
    }
    if (normalized === 'tap') {
      return this.adapters.get(PaymentProviderCode.tap) ?? null;
    }
    if (normalized === 'paymob' || normalized === 'fawry' || normalized === 'meeza') {
      return this.adapters.get(PaymentProviderCode.paymob) ?? null;
    }
    if (normalized === 'web_sandbox') {
      return this.adapters.get(PaymentProviderCode.web_sandbox) ?? null;
    }
    return this.adapters.get(PaymentProviderCode.web_sandbox) ?? null;
  }
}
