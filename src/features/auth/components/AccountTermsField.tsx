import { Checkbox, Form } from 'antd';
import { Link } from 'react-router-dom';

import { routes } from '../../../routes/paths';

export default function AccountTermsField({ disabled }: { disabled?: boolean }) {
  return (
    <Form.Item
      name="acceptedTerms"
      valuePropName="checked"
      className="account-terms-field"
      rules={[
        {
          validator: (_, checked: boolean) =>
            checked
              ? Promise.resolve()
              : Promise.reject(
                  new Error('Accept the terms and acknowledge the privacy notice to continue.'),
                ),
        },
      ]}
    >
      <Checkbox disabled={disabled} aria-required="true">
        I agree to the{' '}
        <Link to={routes.terms} target="_blank" rel="noopener noreferrer">
          Terms of Use
        </Link>{' '}
        and acknowledge the{' '}
        <Link to={routes.privacy} target="_blank" rel="noopener noreferrer">
          Privacy Notice
        </Link>
        .
      </Checkbox>
    </Form.Item>
  );
}
